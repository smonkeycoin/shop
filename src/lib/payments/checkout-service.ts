import "server-only";

import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  createMercadoPagoOrder,
  fetchMercadoPagoOrder,
  getMercadoPagoStatusDetail,
  isMercadoPagoPaid,
  MERCADOPAGO_PROVIDER,
  sanitizeMercadoPagoSnapshot,
  verifyMercadoPagoOrderSnapshot,
  type MercadoPagoBrickPayload,
  type MercadoPagoOrder,
} from "./mercadopago";
import { createFailedPaymentAttemptUpdate, MercadoPagoApiError } from "./mercadopago-diagnostics";
import { recordAdminOrderAlertFailure, sendAdminOrderAlertEmail, sendOrderConfirmationEmail } from "./order-emails";

// The migration adds payment tables; generated Supabase types are refreshed after DB migration.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AdminSupabase = ReturnType<typeof createAdminClient> & any;

export async function prepareMercadoPagoCheckout(orderId: string) {
  const supabase = createAdminClient() as AdminSupabase;
  const order = await getCheckoutOrder(supabase, orderId);
  const idempotencyKey = randomUUID();
  const externalReference = order.id;

  const { error: orderUpdateError } = await supabase
    .from("orders")
    .update({
      payment_provider: MERCADOPAGO_PROVIDER,
      payment_status: "pending_payment",
      checkout_mode: MERCADOPAGO_PROVIDER,
      shipping_status: "unfulfilled",
      fulfillment_status: "unfulfilled",
      is_test: process.env.VERCEL_ENV === "production" ? false : true,
    })
    .eq("id", order.id);
  if (orderUpdateError) throw orderUpdateError;

  const sessionResult = await supabase.from("checkout_sessions").upsert(
    {
      order_id: order.id,
      provider: MERCADOPAGO_PROVIDER,
      status: "pending",
      idempotency_key: idempotencyKey,
      public_lookup_token: order.public_lookup_token,
      expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      metadata: { order_number: order.order_number },
    },
    { onConflict: "order_id" },
  ).select("*").single();
  if (sessionResult.error) throw sessionResult.error;

  const attemptKey = String(sessionResult.data.idempotency_key);
  const attemptResult = await supabase.from("payment_attempts").upsert(
    {
      order_id: order.id,
      provider: MERCADOPAGO_PROVIDER,
      status: "pending",
      amount: order.total,
      currency: order.currency,
      idempotency_key: attemptKey,
      external_reference: externalReference,
      request_snapshot: { order_number: order.order_number, amount: order.total, currency: order.currency },
    },
    { onConflict: "idempotency_key" },
  ).select("*").single();
  if (attemptResult.error) throw attemptResult.error;

  return {
    order,
    checkoutSession: sessionResult.data,
    paymentAttempt: attemptResult.data,
  };
}

export async function submitMercadoPagoPayment(input: { orderId: string; paymentData: MercadoPagoBrickPayload }) {
  const supabase = createAdminClient() as AdminSupabase;
  const order = await getCheckoutOrder(supabase, input.orderId);
  const { data: attempt, error: attemptError } = await supabase
    .from("payment_attempts")
    .select("*")
    .eq("order_id", order.id)
    .eq("provider", MERCADOPAGO_PROVIDER)
    .maybeSingle();
  if (attemptError) throw attemptError;
  if (!attempt) throw new Error("payment_attempt_not_found");
  if (attempt.status === "paid" && attempt.provider_order_id) {
    return { order, providerOrder: await fetchMercadoPagoOrder(attempt.provider_order_id), alreadyPaid: true };
  }

  const checkoutSession = await getCheckoutSession(supabase, order.id);
  let providerOrder: MercadoPagoOrder;

  try {
    providerOrder = await createMercadoPagoOrder({
      orderId: order.id,
      orderNumber: order.order_number,
      amount: Number(order.total),
      currency: order.currency,
      customerEmail: order.customers?.email ?? input.paymentData.payer?.email ?? "",
      description: `NeumoPractice Shop ${order.order_number}`,
      idempotencyKey: attempt.idempotency_key,
      brick: input.paymentData,
    });
  } catch (error) {
    if (error instanceof MercadoPagoApiError) {
      const diagnostics = error.diagnostics;
      await supabase
        .from("payment_attempts")
        .update(createFailedPaymentAttemptUpdate(diagnostics))
        .eq("id", attempt.id);

      await supabase
        .from("checkout_sessions")
        .update({ status: "failed" })
        .eq("order_id", order.id);

      await supabase
        .from("orders")
        .update({ payment_status: "failed" })
        .eq("id", order.id);

      await releaseFailedPaymentReservation(supabase, order.id);

      console.error("mercadopago_create_order_failed", {
        internal_order_id: order.id,
        checkout_session_id: checkoutSession?.id ?? null,
        payment_attempt_id: attempt.id,
        http_status: diagnostics.http_status,
        provider_code: diagnostics.provider_code,
        status_detail: diagnostics.provider_status_detail,
        cause_codes: diagnostics.provider_cause_codes,
        provider_request_id: diagnostics.provider_request_id,
      });
    } else {
      const failureCode = error instanceof Error ? error.message : "mercadopago_pre_provider_failed";
      await supabase
        .from("payment_attempts")
        .update(createLocalFailedPaymentAttemptUpdate(failureCode))
        .eq("id", attempt.id);

      await supabase
        .from("checkout_sessions")
        .update({ status: "failed" })
        .eq("order_id", order.id);

      await supabase
        .from("orders")
        .update({ payment_status: "failed" })
        .eq("id", order.id);

      await releaseFailedPaymentReservation(supabase, order.id);

      console.error("mercadopago_pre_provider_payment_failed", {
        internal_order_id: order.id,
        checkout_session_id: checkoutSession?.id ?? null,
        payment_attempt_id: attempt.id,
        failure_code: sanitizeFailureCode(failureCode),
      });
    }

    throw error;
  }
  const providerOrderId = requireProviderOrderId(providerOrder);
  const status = getMercadoPagoStatusDetail(providerOrder);

  await supabase
    .from("payment_attempts")
    .update({
      status: "submitted",
      provider_order_id: providerOrderId,
      provider_status: status.status,
      provider_status_detail: status.statusDetail,
      response_snapshot: sanitizeMercadoPagoSnapshot(providerOrder),
      error_message: null,
    })
    .eq("id", attempt.id);

  await supabase
    .from("checkout_sessions")
    .update({ status: "submitted", provider_order_id: providerOrderId })
    .eq("order_id", order.id);

  await supabase
    .from("orders")
    .update({ provider_order_id: providerOrderId, payment_provider: MERCADOPAGO_PROVIDER })
    .eq("id", order.id);

  if (isMercadoPagoPaid(providerOrder)) {
    try {
      await confirmPaidOrderFromProvider(providerOrderId, providerOrder);
    } catch (error) {
      console.error("mercadopago_paid_order_reconciliation_failed", {
        internal_order_id: order.id,
        provider_order_id: providerOrderId,
        checkout_session_id: checkoutSession?.id ?? null,
        payment_attempt_id: attempt.id,
        error: sanitizeFailureCode(error instanceof Error ? error.message : "unknown_error"),
      });

      return { order, providerOrder, alreadyPaid: false, reconciliationPending: true };
    }
  }

  return { order, providerOrder, alreadyPaid: false, reconciliationPending: false };
}

async function getCheckoutSession(supabase: AdminSupabase, orderId: string) {
  const { data, error } = await supabase
    .from("checkout_sessions")
    .select("id")
    .eq("order_id", orderId)
    .maybeSingle();

  if (error) throw error;
  return data as { id: string } | null;
}

function createLocalFailedPaymentAttemptUpdate(failureCode: string) {
  const code = sanitizeFailureCode(failureCode);
  return {
    status: "failed",
    provider_order_id: null,
    provider_status: "pre_provider_failed",
    provider_status_detail: code,
    error_message: code,
    response_snapshot: {
      provider: MERCADOPAGO_PROVIDER,
      operation: "create_order",
      stage: "pre_provider",
      failure_code: code,
      occurred_at: new Date().toISOString(),
    },
  };
}

function sanitizeFailureCode(value: string) {
  return value.replace(/[^a-zA-Z0-9_.:-]/g, "_").slice(0, 120) || "mercadopago_pre_provider_failed";
}

async function releaseFailedPaymentReservation(supabase: AdminSupabase, orderId: string) {
  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("id,status,inventory_release_applied_at,inventory_sale_applied_at")
    .eq("id", orderId)
    .single();
  if (orderError) throw orderError;
  if (order.inventory_release_applied_at || order.inventory_sale_applied_at) return;

  const { data: allocations, error: allocationsError } = await supabase
    .from("order_inventory_allocations")
    .select("id,product_id,variant_id,inventory_id,quantity_reserved")
    .eq("order_id", orderId)
    .is("release_applied_at", null)
    .is("sale_applied_at", null);
  if (allocationsError) throw allocationsError;
  if (!allocations?.length) return;

  const now = new Date().toISOString();
  for (const allocation of allocations) {
    const { data: inventory, error: inventoryError } = await supabase
      .from("inventory")
      .select("id,quantity_reserved")
      .eq("id", allocation.inventory_id)
      .single();
    if (inventoryError) throw inventoryError;

    const previousReserved = Number(inventory.quantity_reserved ?? 0);
    const releaseQuantity = Number(allocation.quantity_reserved ?? 0);
    const nextReserved = Math.max(0, previousReserved - releaseQuantity);

    const { error: inventoryUpdateError } = await supabase
      .from("inventory")
      .update({ quantity_reserved: nextReserved, updated_at: now })
      .eq("id", allocation.inventory_id);
    if (inventoryUpdateError) throw inventoryUpdateError;

    const { error: allocationUpdateError } = await supabase
      .from("order_inventory_allocations")
      .update({ release_applied_at: now })
      .eq("id", allocation.id)
      .is("release_applied_at", null)
      .is("sale_applied_at", null);
    if (allocationUpdateError) throw allocationUpdateError;

    const { error: movementError } = await supabase.from("inventory_movements").insert({
      product_id: allocation.product_id,
      variant_id: allocation.variant_id,
      order_id: orderId,
      quantity: -releaseQuantity,
      previous_quantity: previousReserved,
      new_quantity: nextReserved,
      type: "release",
      reason: "Mercado Pago create order failed",
      metadata: { source: "mercadopago_create_order_failed" },
    });
    if (movementError) throw movementError;
  }

  const { error: orderUpdateError } = await supabase
    .from("orders")
    .update({
      status: "cancelled",
      payment_status: "failed",
      shipping_status: "cancelled",
      fulfillment_status: "cancelled",
      cancelled_at: now,
      inventory_release_applied_at: now,
      updated_at: now,
    })
    .eq("id", orderId)
    .is("provider_order_id", null);
  if (orderUpdateError) throw orderUpdateError;

  const { error: eventError } = await supabase.from("order_events").insert({
    order_id: orderId,
    actor_id: null,
    event_type: "payment.failed",
    from_status: order.status,
    to_status: "cancelled",
    notes: "Mercado Pago create order failed; reservation released",
    metadata: { source: "mercadopago_create_order_failed" },
  });
  if (eventError) throw eventError;
}

export async function reconcileMercadoPagoPaymentByOrderId(orderId: string) {
  const supabase = createAdminClient() as AdminSupabase;
  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("id,provider_order_id")
    .eq("id", orderId)
    .single();
  if (orderError) throw orderError;

  const providerOrderId = order.provider_order_id;
  if (!providerOrderId) throw new Error("provider_order_id_missing");
  return confirmPaidOrderFromProvider(providerOrderId);
}

export async function confirmPaidOrderFromProvider(providerOrderId: string, prefetchedOrder?: MercadoPagoOrder) {
  const supabase = createAdminClient() as AdminSupabase;
  const providerOrder = prefetchedOrder ?? await fetchMercadoPagoOrder(providerOrderId);
  const internalOrderId = String(providerOrder.external_reference ?? "");
  if (!internalOrderId) throw new Error("mercadopago_external_reference_missing");

  const order = await getCheckoutOrder(supabase, internalOrderId);
  verifyMercadoPagoOrderSnapshot(providerOrder, {
    orderId: order.id,
    amount: Number(order.total),
    currency: order.currency,
  });

  const status = getMercadoPagoStatusDetail(providerOrder);
  const isPaid = isMercadoPagoPaid(providerOrder);

  await supabase
    .from("payment_attempts")
    .update({
      provider_order_id: providerOrderId,
      provider_status: status.status,
      provider_status_detail: status.statusDetail,
      response_snapshot: sanitizeMercadoPagoSnapshot(providerOrder),
      status: isPaid ? "paid" : status.status === "failed" ? "failed" : "submitted",
    })
    .eq("order_id", order.id)
    .eq("provider", MERCADOPAGO_PROVIDER);

  if (!isPaid) {
    return { paid: false, orderId: order.id, providerOrderId, status };
  }

  const { error } = await supabase.rpc("confirm_paid_order", {
    target_order_id: order.id,
    provider_input: MERCADOPAGO_PROVIDER,
    provider_order_id_input: providerOrderId,
    provider_status_input: status.status,
    provider_status_detail_input: status.statusDetail,
    provider_payload: sanitizeMercadoPagoSnapshot(providerOrder),
  });
  if (error) throw error;

  await sendOrderConfirmationEmail(order.id);
  try {
    await sendAdminOrderAlertEmail(order.id);
  } catch (adminAlertError) {
    try {
      await recordAdminOrderAlertFailure(order.id, adminAlertError);
    } catch (recordError) {
      console.error("admin_order_alert_failure_record_failed", {
        internal_order_id: order.id,
        error: recordError instanceof Error ? recordError.message : "unknown_error",
      });
    }
  }
  return { paid: true, orderId: order.id, providerOrderId, status };
}

async function getCheckoutOrder(supabase: AdminSupabase, orderId: string) {
  const { data, error } = await supabase
    .from("orders")
    .select("id,order_number,total,currency,payment_status,provider_order_id,public_lookup_token,customers(email)")
    .eq("id", orderId)
    .single();

  if (error) throw error;
  return data as {
    id: string;
    order_number: string;
    total: number;
    currency: string;
    payment_status: string;
    provider_order_id: string | null;
    public_lookup_token: string;
    customers?: { email?: string | null } | null;
  };
}

function requireProviderOrderId(order: MercadoPagoOrder) {
  if (!order.id) {
    throw new Error("mercadopago_order_id_missing");
  }

  return order.id;
}

import "server-only";

import { buildAdminOrderAlertEmail, buildOrderConfirmationEmail, buildShippingConfirmationEmail, formatEmailMoney, type TransactionalEmailOrder } from "@/lib/email/transactional-templates";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStoragePublicUrl } from "@/lib/supabase/storage";
import { sendResendEmail } from "@/lib/email/resend";
import { nextEmailAttemptCount } from "./email-event-idempotency";
import { ADMIN_ORDER_ALERT_EMAILS, resolveAdminOrderAlertRecipients } from "./admin-order-alert-recipients";

type AdminClient = ReturnType<typeof createAdminClient>;

type OrderEmailData = {
  id: string;
  order_number: string;
  created_at?: string | null;
  total: number | string | null;
  currency: string;
  shipping_zone?: string | null;
  carrier?: string | null;
  subtotal?: number | string | null;
  shipping?: number | string | null;
  tracking_number?: string | null;
  tracking_url?: string | null;
  order_items?: Array<{
    name: string;
    sku: string;
    quantity: number;
    unit_price: number | string;
    total: number | string;
    image_path?: string | null;
  }>;
  order_addresses?: OrderEmailAddress[];
  customers?: {
    first_name?: string | null;
    last_name?: string | null;
    email?: string | null;
    phone?: string | null;
  } | null;
};

type OrderEmailAddress = {
  street?: string | null;
  exterior_number?: string | null;
  interior_number?: string | null;
  neighborhood?: string | null;
  postal_code?: string | null;
  city?: string | null;
  state?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  delivery_references?: string | null;
  location_confirmed_at?: string | null;
  delivery_lat?: number | string | null;
  delivery_lng?: number | string | null;
  google_place_id?: string | null;
};

export async function sendOrderConfirmationEmail(orderId: string) {
  return sendOrderEmail({
    orderId,
    type: "order_confirmation",
    semanticKey: `order_confirmation:${orderId}`,
    subjectFor: () => "Recibimos tu pedido NeumoPractice",
    build: (order) => buildOrderConfirmationEmail(toTransactionalOrder(order)),
  });
}

export async function sendShippingConfirmationEmail(orderId: string) {
  return sendOrderEmail({
    orderId,
    type: "shipping_confirmation",
    semanticKey: `shipping_confirmation:${orderId}`,
    subjectFor: () => "Tu pedido NeumoPractice ya va en camino",
    build: (order) => buildShippingConfirmationEmail(toTransactionalOrder(order)),
  });
}

export async function sendAdminOrderAlertEmail(orderId: string) {
  return sendOrderEmail({
    orderId,
    type: "admin_order_alert",
    semanticKey: `admin_order_alert:${orderId}`,
    subjectFor: (order) => `Nuevo pedido pagado · ${order.order_number} · ${formatEmailMoney(Number(order.total ?? 0), order.currency || "MXN")}`,
    getRecipients: async (supabase) => {
      const { data, error } = await supabase
        .from("admin_profiles")
        .select("email,is_active")
        .in("email", ADMIN_ORDER_ALERT_EMAILS);
      if (error) throw error;

      return resolveAdminOrderAlertRecipients(data ?? []).map((recipient) => recipient.email);
    },
    recipientDisplay: (recipients) => `${recipients.length} admins`,
    build: (order) => buildAdminOrderAlertEmail(toTransactionalOrder(order)),
    onFinalStatus: async (supabase, payload) => {
      if (payload.status !== "sent" && payload.status !== "failed") return;
      await logAdminOrderAlertAudit(supabase, payload.status === "sent" ? "admin_order_alert.sent" : "admin_order_alert.failed", orderId, {
        status: payload.status,
        recipient_count: payload.recipientCount,
        error_code: payload.errorMessage ? sanitizeEventDetail(payload.errorMessage) : null,
      });
    },
  });
}

export async function recordAdminOrderAlertFailure(orderId: string, error: unknown) {
  // The migration adds email_events; generated Supabase types are refreshed after DB migration.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabase = createAdminClient() as any;
  const semanticKey = `admin_order_alert:${orderId}`;
  const existing = await supabase.from("email_events").select("*").eq("semantic_key", semanticKey).maybeSingle();
  if (existing.error) throw existing.error;
  if (existing.data?.status === "sent") return;

  const attemptCount = nextEmailAttemptCount(existing.data?.attempt_count);
  const errorMessage = sanitizeEventDetail(error instanceof Error ? error.message : "admin_order_alert_failed");
  await upsertEmailEvent(supabase, {
    orderId,
    semanticKey,
    type: "admin_order_alert",
    status: "failed",
    toEmail: "admin notifications",
    subject: "Nuevo pedido pagado",
    providerMessageId: null,
    errorMessage,
    attemptCount,
    recipientCount: Number(existing.data?.recipient_count ?? 0),
  });
  await logAdminOrderAlertAudit(supabase, "admin_order_alert.failed", orderId, {
    status: "failed",
    recipient_count: Number(existing.data?.recipient_count ?? 0),
    error_code: errorMessage,
  });
}

async function sendOrderEmail({
  orderId,
  type,
  semanticKey,
  subjectFor,
  build,
  getRecipients,
  onFinalStatus,
  recipientDisplay,
}: {
  orderId: string;
  type: "order_confirmation" | "shipping_confirmation" | "admin_order_alert";
  semanticKey: string;
  subjectFor: (order: OrderEmailData) => string;
  build: (order: OrderEmailData) => { html: string; text: string };
  getRecipients?: (supabase: AdminClient, order: OrderEmailData) => Promise<string[]>;
  recipientDisplay?: (recipients: string[], order: OrderEmailData) => string;
  onFinalStatus?: (
    supabase: AdminClient,
    payload: { status: string; recipientCount: number; providerMessageId: string | null; errorMessage: string | null },
  ) => Promise<void>;
}) {
  // The migration adds email_events; generated Supabase types are refreshed after DB migration.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabase = createAdminClient() as any;
  const existing = await supabase.from("email_events").select("*").eq("semantic_key", semanticKey).maybeSingle();

  if (existing.error) throw existing.error;
  if (existing.data?.status === "sent" || existing.data?.status === "pending") {
    return { status: existing.data.status as "sent" | "pending", duplicate: true, attemptCount: Number(existing.data.attempt_count ?? 0), providerMessageId: existing.data.provider_message_id ?? null };
  }

  const { data: orderRow, error: orderError } = await supabase
    .from("orders")
    .select("id,customer_id,order_number,created_at,subtotal,shipping,shipping_amount,total,currency,shipping_zone,carrier,tracking_number,tracking_url")
    .eq("id", orderId)
    .single();

  if (orderError) throw orderError;

  const [{ data: customer, error: customerError }, { data: items, error: itemsError }, { data: addresses, error: addressesError }] = await Promise.all([
    supabase.from("customers").select("first_name,last_name,email,phone").eq("id", orderRow.customer_id).maybeSingle(),
    supabase.from("order_items").select("name,sku,quantity,unit_price,total,image_path").eq("order_id", orderId).order("created_at", { ascending: true }),
    supabase
      .from("order_addresses")
      .select("first_name,last_name,street,exterior_number,interior_number,neighborhood,postal_code,city,state,delivery_references,location_confirmed_at,delivery_lat,delivery_lng,google_place_id")
      .eq("order_id", orderId)
      .eq("type", "shipping")
      .limit(1),
  ]);

  if (customerError) throw customerError;
  if (itemsError) throw itemsError;
  if (addressesError) throw addressesError;

  const order = {
    ...orderRow,
    customers: customer,
    order_items: items ?? [],
    order_addresses: addresses ?? [],
  } as OrderEmailData;

  const subject = subjectFor(order);
  const recipients = getRecipients ? await getRecipients(supabase, order) : [order.customers?.email ?? ""].filter(Boolean);
  const recipientCount = recipients.length;
  const toEmail = recipientDisplay ? recipientDisplay(recipients, order) : recipients[0] ?? null;
  const attemptCount = nextEmailAttemptCount(existing.data?.attempt_count);
  const reserved = await reserveEmailEvent(supabase, {
    orderId,
    semanticKey,
    type,
    toEmail,
    subject,
    attemptCount,
    recipientCount,
    hasExistingEvent: Boolean(existing.data),
  });

  if (!reserved.canSend) {
    return {
      status: "pending" as const,
      duplicate: true,
      attemptCount: reserved.attemptCount,
      providerMessageId: reserved.providerMessageId,
    };
  }

  if (!recipients.length) {
    await upsertEmailEvent(supabase, {
      orderId,
      semanticKey,
      type,
      status: "skipped",
      toEmail: null,
      subject,
      providerMessageId: null,
      errorMessage: getRecipients ? "missing_admin_recipients" : "missing_customer_email",
      attemptCount,
      recipientCount,
    });
    return { status: "skipped" as const, duplicate: false, attemptCount, providerMessageId: null };
  }

  const content = build(order);
  const result = await sendResendEmail({ to: getRecipients ? recipients : recipients[0], subject, ...content });
  await upsertEmailEvent(supabase, {
    orderId,
    semanticKey,
    type,
    status: result.status,
    toEmail,
    subject,
    providerMessageId: result.providerMessageId,
    errorMessage: result.errorMessage,
    attemptCount,
    recipientCount,
  });
  await onFinalStatus?.(supabase, {
    status: result.status,
    recipientCount,
    providerMessageId: result.providerMessageId,
    errorMessage: result.errorMessage,
  });

  return { status: result.status, duplicate: false, attemptCount, providerMessageId: result.providerMessageId };
}

async function reserveEmailEvent(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  payload: {
    orderId: string;
    semanticKey: string;
    type: string;
    toEmail: string | null;
    subject: string;
    attemptCount: number;
    recipientCount: number;
    hasExistingEvent: boolean;
  },
) {
  if (payload.hasExistingEvent) {
    await upsertEmailEvent(supabase, {
      orderId: payload.orderId,
      semanticKey: payload.semanticKey,
      type: payload.type,
      status: "pending",
      toEmail: payload.toEmail,
      subject: payload.subject,
      providerMessageId: null,
      errorMessage: null,
      attemptCount: payload.attemptCount,
      recipientCount: payload.recipientCount,
    });
    return { canSend: true, attemptCount: payload.attemptCount, providerMessageId: null };
  }

  const { error } = await supabase.from("email_events").insert({
    order_id: payload.orderId,
    semantic_key: payload.semanticKey,
    type: payload.type,
    status: "pending",
    to_email: payload.toEmail,
    subject: payload.subject,
    provider: "resend",
    provider_message_id: null,
    error_message: null,
    attempt_count: payload.attemptCount,
    recipient_count: payload.recipientCount,
    sent_at: null,
  });

  if (!error) {
    return { canSend: true, attemptCount: payload.attemptCount, providerMessageId: null };
  }

  if (error.code !== "23505") {
    throw error;
  }

  const current = await supabase.from("email_events").select("*").eq("semantic_key", payload.semanticKey).maybeSingle();
  if (current.error) throw current.error;

  return {
    canSend: false,
    attemptCount: Number(current.data?.attempt_count ?? 0),
    providerMessageId: current.data?.provider_message_id ?? null,
  };
}

async function upsertEmailEvent(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  payload: {
    orderId: string;
    semanticKey: string;
    type: string;
    status: string;
    toEmail: string | null;
    subject: string;
    providerMessageId: string | null;
    errorMessage: string | null;
    attemptCount: number;
    recipientCount: number;
  },
) {
  const { error } = await supabase.from("email_events").upsert(
    {
      order_id: payload.orderId,
      semantic_key: payload.semanticKey,
      type: payload.type,
      status: payload.status,
      to_email: payload.toEmail,
      subject: payload.subject,
      provider: "resend",
      provider_message_id: payload.providerMessageId,
      error_message: payload.errorMessage,
      attempt_count: payload.attemptCount,
      recipient_count: payload.recipientCount,
      sent_at: payload.status === "sent" ? new Date().toISOString() : null,
    },
    { onConflict: "semantic_key" },
  );

  if (error) throw error;
}

function toTransactionalOrder(order: OrderEmailData): TransactionalEmailOrder {
  const address = order.order_addresses?.[0] ?? null;
  return {
    id: order.id,
    orderNumber: order.order_number,
    createdAt: order.created_at,
    subtotal: Number(order.subtotal ?? 0),
    shipping: normalizeShippingAmount(order),
    total: Number(order.total ?? 0),
    currency: order.currency || "MXN",
    shippingZone: order.shipping_zone,
    carrier: order.carrier,
    trackingNumber: order.tracking_number,
    trackingUrl: order.tracking_url,
    customer: {
      firstName: order.customers?.first_name,
      lastName: order.customers?.last_name,
      email: order.customers?.email,
      phone: order.customers?.phone,
    },
    address: address ? {
      firstName: address.first_name,
      lastName: address.last_name,
      street: address.street,
      exteriorNumber: address.exterior_number,
      interiorNumber: address.interior_number,
      neighborhood: address.neighborhood,
      postalCode: address.postal_code,
      city: address.city,
      state: address.state,
      country: "México",
      deliveryReferences: address.delivery_references,
      locationConfirmedAt: address.location_confirmed_at,
      deliveryLat: address.delivery_lat,
      deliveryLng: address.delivery_lng,
      googlePlaceId: address.google_place_id,
    } : null,
    items: (order.order_items ?? []).map((item) => ({
      name: item.name,
      sku: item.sku,
      quantity: Number(item.quantity ?? 0),
      unitPrice: Number(item.unit_price ?? 0),
      total: Number(item.total ?? 0),
      imageUrl: toEmailImageUrl(item.image_path),
    })),
  };
}

async function logAdminOrderAlertAudit(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  action: "admin_order_alert.sent" | "admin_order_alert.failed" | "admin_order_alert.retry",
  orderId: string,
  afterData: Record<string, unknown>,
) {
  const { error } = await supabase.from("admin_audit_log").insert({
    actor_id: null,
    action,
    entity_type: "order",
    entity_id: orderId,
    before_data: null,
    after_data: afterData,
  });
  if (error) throw error;
}

function sanitizeEventDetail(value: string) {
  return value.replace(/[^a-zA-Z0-9_.:-]/g, "_").slice(0, 120) || "admin_order_alert_failed";
}

function normalizeShippingAmount(order: OrderEmailData) {
  const snapshot = Number((order as { shipping_amount?: number | string | null }).shipping_amount);
  if (Number.isFinite(snapshot) && snapshot > 1000) return snapshot / 100;
  if (Number.isFinite(snapshot)) return snapshot;
  return Number(order.shipping ?? 0);
}

function toEmailImageUrl(path?: string | null) {
  const url = getStoragePublicUrl(path);
  if (!url) return null;
  if (url.startsWith("https://")) return url;
  if (url.startsWith("/")) return `${(process.env.NEXT_PUBLIC_SITE_URL || "https://shop.neumopractice.com").replace(/\/$/, "")}${url}`;
  return null;
}

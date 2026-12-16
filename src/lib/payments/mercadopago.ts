import "server-only";

import crypto from "node:crypto";
import { createMercadoPagoDiagnostic, MercadoPagoApiError } from "./mercadopago-diagnostics";
import { sanitizeMercadoPagoSnapshot } from "./mercadopago-snapshot";
import {
  assertMercadoPagoIdempotencyKey,
  buildMercadoPagoOrderPayload,
  createMercadoPagoRequestShape,
  isMercadoPagoSuccessStatus,
  resolvePaymentMethodTypeFromMetadata,
  type CreateMercadoPagoOrderInput,
  type MercadoPagoOrder,
} from "./mercadopago-order-payload";

export type { CreateMercadoPagoOrderInput, MercadoPagoBrickPayload, MercadoPagoOrder } from "./mercadopago-order-payload";

export const MERCADOPAGO_PROVIDER = "mercadopago";
const MERCADOPAGO_API_BASE = "https://api.mercadopago.com";

export function getMercadoPagoPublicKey() {
  return process.env.NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY ?? "";
}

export function assertMercadoPagoServerEnv() {
  const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN;

  if (!accessToken) {
    throw new Error("missing_mercadopago_access_token");
  }

  return { accessToken };
}

export function assertMercadoPagoWebhookEnv() {
  const webhookSecret = process.env.MERCADOPAGO_WEBHOOK_SECRET;

  if (!webhookSecret) {
    throw new Error("missing_mercadopago_webhook_secret");
  }

  return { webhookSecret };
}

export async function createMercadoPagoOrder(input: CreateMercadoPagoOrderInput) {
  const { accessToken } = assertMercadoPagoServerEnv();
  assertMercadoPagoIdempotencyKey(input.idempotencyKey);
  const paymentMethodType = await getPaymentMethodType(input.brick.payment_method_id, input.brick.payment_type_id);
  const payload = buildMercadoPagoOrderPayload({ ...input, paymentMethodType });
  console.info("mercadopago_create_order_request_shape", {
    idempotency_key_length: input.idempotencyKey.length,
    brick_submit_shape: createMercadoPagoBrickSubmitShape(input.brick),
    request: createMercadoPagoRequestShape(payload),
  });

  const response = await fetch(`${MERCADOPAGO_API_BASE}/v1/orders`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      "X-Idempotency-Key": input.idempotencyKey,
    },
    body: JSON.stringify(payload),
  });

  return readMercadoPagoResponse(response, "create_order");
}

async function getPaymentMethodType(paymentMethodId: string | undefined, submittedType: string | undefined) {
  const type = submittedType?.trim();
  if (type) return type;

  const id = paymentMethodId?.trim();
  if (!id) throw new Error("mercadopago_payment_method_id_missing");

  const methods = await fetchMercadoPagoPaymentMethods();
  return resolvePaymentMethodTypeFromMetadata(methods, id);
}

async function fetchMercadoPagoPaymentMethods() {
  const { accessToken } = assertMercadoPagoServerEnv();
  const response = await fetch(`${MERCADOPAGO_API_BASE}/v1/payment_methods`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("mercadopago_payment_methods_lookup_failed");
  }

  const payload = await response.json();
  return Array.isArray(payload) ? payload as Array<{ id?: string | null; payment_type_id?: string | null }> : [];
}

export function createMercadoPagoBrickSubmitShape(value: unknown) {
  const payload = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const payer = payload.payer && typeof payload.payer === "object" ? payload.payer as Record<string, unknown> : {};

  return {
    keys: Object.keys(payload).sort(),
    field_types: Object.fromEntries(Object.entries(payload).map(([key, current]) => [key, typeof current])),
    payment_method_id_present: isPresent(payload.payment_method_id),
    payment_type_id_present: isPresent(payload.payment_type_id),
    installments_present: isPresent(payload.installments),
    token_present: isPresent(payload.token),
    payer_email_present: isPresent(payer.email),
  };
}

export async function fetchMercadoPagoOrder(providerOrderId: string) {
  const { accessToken } = assertMercadoPagoServerEnv();
  const response = await fetch(`${MERCADOPAGO_API_BASE}/v1/orders/${encodeURIComponent(providerOrderId)}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    cache: "no-store",
  });

  return readMercadoPagoResponse(response, "fetch_order");
}

export function verifyMercadoPagoSignature({
  xSignature,
  xRequestId,
  dataId,
  secret,
}: {
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string | null;
  secret: string;
}) {
  if (!xSignature || !secret) return false;
  const parts = new Map(
    xSignature.split(",").map((part) => {
      const [key, ...value] = part.trim().split("=");
      return [key, value.join("=")] as const;
    }),
  );
  const ts = parts.get("ts");
  const v1 = parts.get("v1");

  if (!ts || !v1) return false;

  let manifest = "";
  if (dataId) manifest += `id:${dataId};`;
  if (xRequestId) manifest += `request-id:${xRequestId};`;
  manifest += `ts:${ts};`;

  const digest = crypto.createHmac("sha256", secret).update(manifest).digest("hex");
  return safeEqualHex(digest, v1);
}

export function isMercadoPagoPaid(order: MercadoPagoOrder) {
  const payments = order.transactions?.payments ?? [];
  const hasAccreditedPayment = payments.some(
    (payment) => payment.status === "processed" && payment.status_detail === "accredited",
  );

  return (order.status === "processed" && order.status_detail === "accredited") || hasAccreditedPayment;
}

export function getMercadoPagoStatusDetail(order: MercadoPagoOrder) {
  const payment = order.transactions?.payments?.[0];
  return {
    status: order.status ?? payment?.status ?? "unknown",
    statusDetail: order.status_detail ?? payment?.status_detail ?? "unknown",
  };
}

export function verifyMercadoPagoOrderSnapshot(order: MercadoPagoOrder, expected: { orderId: string; amount: number; currency: string }) {
  const externalReference = order.external_reference;
  const amount = Number(order.total_amount ?? order.transactions?.payments?.[0]?.amount);
  const currency = String(order.currency ?? expected.currency).toUpperCase();
  const country = String(order.country_code ?? "").toUpperCase();

  if (externalReference !== expected.orderId) {
    throw new Error("mercadopago_external_reference_mismatch");
  }

  if (Number.isFinite(amount) && Math.round(amount * 100) !== Math.round(expected.amount * 100)) {
    throw new Error("mercadopago_amount_mismatch");
  }

  if (currency !== expected.currency.toUpperCase()) {
    throw new Error("mercadopago_currency_mismatch");
  }

  if (country && country !== "MX" && country !== "MEX") {
    throw new Error("mercadopago_country_mismatch");
  }
}

export { sanitizeMercadoPagoSnapshot };

async function readMercadoPagoResponse(response: Response, operation: "create_order" | "fetch_order"): Promise<MercadoPagoOrder> {
  const payload = await readProviderPayload(response);
  if (!isMercadoPagoSuccessStatus(response.status)) {
    throw new MercadoPagoApiError(createMercadoPagoDiagnostic({
      body: payload,
      httpStatus: response.status,
      operation,
      providerRequestId: response.headers.get("x-request-id") ?? response.headers.get("x-meli-request-id"),
    }));
  }

  return payload as MercadoPagoOrder;
}

async function readProviderPayload(response: Response) {
  const text = await response.text().catch(() => "");
  if (!text.trim()) return {};

  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

function isPresent(value: unknown) {
  return typeof value === "string" ? Boolean(value.trim()) : value != null;
}

function safeEqualHex(left: string, right: string) {
  const leftBuffer = Buffer.from(left, "hex");
  const rightBuffer = Buffer.from(right, "hex");

  if (leftBuffer.length !== rightBuffer.length) return false;
  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

import type { MercadoPagoBrickPayload } from "./mercadopago-order-payload";

type BrickRecord = Record<string, unknown>;

export function buildMercadoPagoBrickPaymentData(formData: unknown, additionalData: unknown): MercadoPagoBrickPayload {
  const form = toRecord(formData);
  const payer = toRecord(form.payer);
  const additional = toRecord(additionalData);
  const payerEmail = stringValue(payer.email);

  return {
    token: stringValue(form.token),
    payment_method_id: stringValue(form.payment_method_id),
    payment_type_id: stringValue(additional.paymentTypeId),
    installments: numberValue(form.installments),
    payer: payerEmail ? { email: payerEmail } : undefined,
  };
}

export function createMercadoPagoBrickCallbackShape(formData: unknown, additionalData: unknown) {
  const form = toRecord(formData);
  const payer = toRecord(form.payer);
  const additional = toRecord(additionalData);

  return {
    formData: {
      payment_method_id_present: isPresent(form.payment_method_id),
      token_present: isPresent(form.token),
      installments_present: isPresent(form.installments),
      payer_email_present: isPresent(payer.email),
    },
    additionalData: {
      paymentTypeId_present: isPresent(additional.paymentTypeId),
    },
  };
}

function toRecord(value: unknown): BrickRecord {
  return value && typeof value === "object" ? value as BrickRecord : {};
}

function stringValue(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function numberValue(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function isPresent(value: unknown) {
  return typeof value === "string" ? Boolean(value.trim()) : value != null;
}

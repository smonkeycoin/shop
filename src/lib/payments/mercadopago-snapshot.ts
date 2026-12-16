import type { MercadoPagoOrder } from "./mercadopago-order-payload";

export function sanitizeMercadoPagoSnapshot(value: unknown) {
  const order = value && typeof value === "object" ? value as MercadoPagoOrder : {};
  const payments = Array.isArray(order.transactions?.payments) ? order.transactions.payments : [];

  return {
    id: safeString(order.id),
    type: safeString(valueAt(order, "type")),
    status: safeString(order.status),
    status_detail: safeString(order.status_detail),
    external_reference: safeString(order.external_reference),
    total_amount: safeAmount(order.total_amount),
    total_paid_amount: safeAmount(valueAt(order, "total_paid_amount")),
    currency: safeString(order.currency),
    country_code: safeString(order.country_code),
    processing_mode: safeString(valueAt(order, "processing_mode")),
    capture_mode: safeString(valueAt(order, "capture_mode")),
    created_date: safeString(valueAt(order, "created_date")),
    last_updated_date: safeString(valueAt(order, "last_updated_date")),
    transactions: {
      payments: payments.map((payment) => ({
        id: safeString(payment.id),
        status: safeString(payment.status),
        status_detail: safeString(payment.status_detail),
        amount: safeAmount(payment.amount),
        paid_amount: safeAmount(payment.paid_amount),
        reference_id: safeString(valueAt(payment, "reference_id")),
        payment_method: {
          id: safeString(payment.payment_method?.id),
          type: safeString(payment.payment_method?.type),
          installments: safeNumber(valueAt(payment.payment_method, "installments")),
          installment_amount: safeAmount(valueAt(payment.payment_method, "installment_amount")),
        },
      })),
    },
  };
}

function valueAt(value: unknown, key: string) {
  if (!value || typeof value !== "object") return undefined;
  return (value as Record<string, unknown>)[key];
}

function safeString(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, 160) : null;
}

function safeAmount(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value.toFixed(2);
  if (typeof value === "string" && value.trim()) return value.trim().slice(0, 40);
  return null;
}

function safeNumber(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

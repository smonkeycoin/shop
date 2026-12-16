import { NextRequest, NextResponse } from "next/server";
import { submitMercadoPagoPayment } from "@/lib/payments/checkout-service";
import { createMercadoPagoBrickSubmitShape, type MercadoPagoBrickPayload } from "@/lib/payments/mercadopago";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const orderId = stringValue(body?.orderId);
    const paymentData = body?.paymentData as MercadoPagoBrickPayload | undefined;

    console.info("mercadopago_brick_submit_shape", createMercadoPagoBrickSubmitShape(paymentData));

    if (!orderId || !paymentData?.token || !paymentData.payment_method_id) {
      return NextResponse.json({ ok: false, error: "payment_data_missing" }, { status: 400 });
    }

    const result = await submitMercadoPagoPayment({ orderId, paymentData });
    return NextResponse.json({
      ok: true,
      orderId: result.order.id,
      orderNumber: result.order.order_number,
      providerOrderId: result.providerOrder.id,
      providerStatus: result.providerOrder.status,
      providerStatusDetail: result.providerOrder.status_detail,
      reconciliationPending: Boolean(result.reconciliationPending),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown_error";
    console.error("[mercadopago:orders]", message);
    return NextResponse.json({ ok: false, error: publicPaymentErrorCode(message) }, { status: 500 });
  }
}

function stringValue(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function publicPaymentErrorCode(message: string) {
  if (
    message === "mercadopago_payment_method_type_unresolved" ||
    message === "mercadopago_payment_method_type_ambiguous" ||
    message === "mercadopago_payment_methods_lookup_failed"
  ) {
    return "payment_method_validation_failed";
  }

  return "mercadopago_payment_failed";
}

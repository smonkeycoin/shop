import { NextRequest, NextResponse } from "next/server";
import { confirmPaidOrderFromProvider } from "@/lib/payments/checkout-service";
import { assertMercadoPagoWebhookEnv, verifyMercadoPagoSignature } from "@/lib/payments/mercadopago";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  let payload: Record<string, unknown> = {};

  try {
    payload = await request.json();
  } catch {
    payload = {};
  }

  const data = typeof payload.data === "object" && payload.data != null ? payload.data as Record<string, unknown> : null;
  const dataId = stringValue(request.nextUrl.searchParams.get("data.id"))
    || stringValue(request.nextUrl.searchParams.get("data_id"))
    || stringValue(data?.id);

  try {
    const { webhookSecret } = assertMercadoPagoWebhookEnv();
    const valid = verifyMercadoPagoSignature({
      xSignature: request.headers.get("x-signature"),
      xRequestId: request.headers.get("x-request-id"),
      dataId,
      secret: webhookSecret,
    });

    if (!valid) {
      return NextResponse.json({ ok: false, error: "invalid_signature" }, { status: 401 });
    }

    if (payload.type !== "order" || !dataId) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    await confirmPaidOrderFromProvider(dataId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[mercadopago:webhook]", error instanceof Error ? error.message : "unknown_error");
    return NextResponse.json({ ok: false, error: "webhook_processing_failed" }, { status: 500 });
  }
}

function stringValue(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

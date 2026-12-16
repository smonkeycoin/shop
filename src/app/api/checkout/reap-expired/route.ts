import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { reapExpiredCheckoutReservations } from "@/lib/payments/reservation-reaper";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const expectedSecret = process.env.CHECKOUT_REAPER_SECRET;
  if (!expectedSecret) {
    console.error("[checkout:reap-expired] missing CHECKOUT_REAPER_SECRET");
    return NextResponse.json({ ok: false, error: "maintenance_not_configured" }, { status: 503 });
  }

  const authorization = request.headers.get("authorization") ?? "";
  if (!isAuthorizedBearer(authorization, expectedSecret)) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  try {
    const dryRun = request.nextUrl.searchParams.get("dryRun") === "true";
    const result = await reapExpiredCheckoutReservations({ dryRun });
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    console.error("[checkout:reap-expired]", error instanceof Error ? error.message : "unknown_error");
    return NextResponse.json({ ok: false, error: "reaper_failed" }, { status: 500 });
  }
}

function isAuthorizedBearer(authorization: string, expectedSecret: string) {
  if (!authorization.startsWith("Bearer ")) return false;
  const provided = authorization.slice("Bearer ".length);
  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(expectedSecret);
  if (providedBuffer.length !== expectedBuffer.length) return false;
  return timingSafeEqual(providedBuffer, expectedBuffer);
}

import { redirect } from "next/navigation";
import { AdminPageHeader, StatusBadge } from "@/components/admin/AdminUi";
import { getCurrentAdminProfile } from "@/lib/repositories/adminRepository";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type PaymentMethod = {
  id?: string;
};

type ResendDomain = {
  name?: string;
  status?: string;
};

export default async function ProviderCheckPage() {
  const { profile, status } = await getCurrentAdminProfile();

  if (status !== "authorized" || !profile) {
    redirect("/admin/login");
  }

  if (profile.role !== "owner" && profile.role !== "admin") {
    redirect("/admin/login?error=unauthorized");
  }

  const diagnostics = await getProviderDiagnostics();
  const ready =
    diagnostics.env.paymentProviderConfigured &&
    diagnostics.env.mpPublicKeyPresent &&
    diagnostics.env.mpAccessTokenPresent &&
    diagnostics.env.mpWebhookSecretPresent &&
    diagnostics.env.resendApiKeyPresent &&
    diagnostics.env.resendFromPresent &&
    diagnostics.mercadoPago.authPass &&
    diagnostics.resend.authPass &&
    diagnostics.resend.domainVerified &&
    diagnostics.webhook.getStatus === 405 &&
    diagnostics.webhook.invalidSignatureStatus === 401;

  return (
    <>
      <AdminPageHeader title="Provider Readiness" eyebrow="Admin / Diagnostics">
        <StatusBadge tone={ready ? "success" : "warning"}>{ready ? "READY" : "NOT READY"}</StatusBadge>
      </AdminPageHeader>

      <section className="admin-detail-grid">
        <article className="admin-panel">
          <h2>Environment</h2>
          <CheckRow label="PAYMENT_PROVIDER" ok={diagnostics.env.paymentProviderConfigured} />
          <CheckRow label="Mercado Pago Public Key" ok={diagnostics.env.mpPublicKeyPresent} />
          <CheckRow label="Mercado Pago Access Token" ok={diagnostics.env.mpAccessTokenPresent} />
          <CheckRow label="Mercado Pago Webhook Secret" ok={diagnostics.env.mpWebhookSecretPresent} />
          <CheckRow label="Resend API Key" ok={diagnostics.env.resendApiKeyPresent} />
          <CheckRow label="Resend From" ok={diagnostics.env.resendFromPresent} />
        </article>

        <article className="admin-panel">
          <h2>Mercado Pago</h2>
          <CheckRow label="Mercado Pago API" ok={diagnostics.mercadoPago.authPass} detail={formatStatus(diagnostics.mercadoPago.statusCode)} />
          <CheckRow label="Visa" ok={diagnostics.mercadoPago.visa} />
          <CheckRow label="Mastercard" ok={diagnostics.mercadoPago.mastercard} />
          <CheckRow label="American Express" ok={diagnostics.mercadoPago.amex} />
          <CheckRow label="Account authenticated" ok={diagnostics.mercadoPago.accountAuthenticated} />
          <CheckRow label="Country/site" ok={diagnostics.mercadoPago.mexicoCompatible} detail={diagnostics.mercadoPago.mexicoCompatible ? "Mexico compatible" : "unverified"} />
        </article>

        <article className="admin-panel">
          <h2>Resend</h2>
          <CheckRow label="Resend API" ok={diagnostics.resend.authPass} detail={formatStatus(diagnostics.resend.statusCode)} />
          <CheckRow label="From configured" ok={diagnostics.resend.fromPresent} />
          <CheckRow label="Domain present" ok={diagnostics.resend.domainPresent} />
          <CheckRow label="Domain status" ok={diagnostics.resend.domainVerified} detail={diagnostics.resend.domainStatus} />
        </article>

        <article className="admin-panel">
          <h2>Webhook</h2>
          <CheckRow label="Webhook endpoint" ok={diagnostics.webhook.getStatus === 405} detail={formatStatus(diagnostics.webhook.getStatus)} />
          <CheckRow label="Signature rejection" ok={diagnostics.webhook.invalidSignatureStatus === 401} detail={formatStatus(diagnostics.webhook.invalidSignatureStatus)} />
        </article>
      </section>
    </>
  );
}

function CheckRow({ detail, label, ok }: { detail?: string; label: string; ok: boolean }) {
  return (
    <div className="admin-list-row">
      <div>
        <strong>{label}</strong>
        {detail ? <span>{detail}</span> : null}
      </div>
      <StatusBadge tone={ok ? "success" : "danger"}>{ok ? "PASS" : "FAIL"}</StatusBadge>
    </div>
  );
}

async function getProviderDiagnostics() {
  const env = {
    paymentProviderConfigured: process.env.PAYMENT_PROVIDER === "mercadopago",
    mpPublicKeyPresent: Boolean(process.env.NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY),
    mpAccessTokenPresent: Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN),
    mpWebhookSecretPresent: Boolean(process.env.MERCADOPAGO_WEBHOOK_SECRET),
    resendApiKeyPresent: Boolean(process.env.RESEND_API_KEY),
    resendFromPresent: Boolean(process.env.RESEND_FROM),
  };

  const [mercadoPago, resend, webhook] = await Promise.all([
    checkMercadoPago(),
    checkResend(),
    checkWebhook(),
  ]);

  return { env, mercadoPago, resend, webhook };
}

async function checkMercadoPago() {
  const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN;

  if (!accessToken) {
    return {
      authPass: false,
      statusCode: null,
      visa: false,
      mastercard: false,
      amex: false,
      accountAuthenticated: false,
      mexicoCompatible: false,
    };
  }

  const [methodsResult, accountResult] = await Promise.all([
    fetch("https://api.mercadopago.com/v1/payment_methods", {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    }).catch(() => null),
    fetch("https://api.mercadopago.com/users/me", {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    }).catch(() => null),
  ]);

  const methods = methodsResult?.ok ? await methodsResult.json() as PaymentMethod[] : [];
  const methodIds = new Set(methods.map((method) => String(method.id ?? "").toLowerCase()));

  let mexicoCompatible = false;
  if (accountResult?.ok) {
    const account = await accountResult.json() as { site_id?: string; country_id?: string };
    const site = String(account.site_id ?? "").toUpperCase();
    const country = String(account.country_id ?? "").toUpperCase();
    mexicoCompatible = site === "MLM" || country === "MX" || country === "MEX";
  }

  return {
    authPass: Boolean(methodsResult?.ok),
    statusCode: methodsResult?.status ?? null,
    visa: methodIds.has("visa"),
    mastercard: methodIds.has("master") || methodIds.has("mastercard"),
    amex: methodIds.has("amex") || methodIds.has("american_express"),
    accountAuthenticated: Boolean(accountResult?.ok),
    mexicoCompatible,
  };
}

async function checkResend() {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM ?? "";
  const fromDomain = extractDomain(from);

  if (!apiKey) {
    return {
      authPass: false,
      statusCode: null,
      fromPresent: Boolean(from),
      domainPresent: Boolean(fromDomain),
      domainStatus: "missing",
      domainVerified: false,
    };
  }

  const response = await fetch("https://api.resend.com/domains", {
    headers: { Authorization: `Bearer ${apiKey}` },
    cache: "no-store",
  }).catch(() => null);
  const payload = response?.ok ? await response.json() : null;
  const domains = Array.isArray(payload?.data) ? payload.data as ResendDomain[] : [];
  const domain = domains.find((item) => item.name?.toLowerCase() === fromDomain?.toLowerCase());
  const domainStatus = domain?.status ?? "missing";

  return {
    authPass: Boolean(response?.ok),
    statusCode: response?.status ?? null,
    fromPresent: Boolean(from),
    domainPresent: Boolean(fromDomain),
    domainStatus,
    domainVerified: domainStatus === "verified",
  };
}

async function checkWebhook() {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://shop.neumopractice.com";
  const endpoint = `${baseUrl.replace(/\/$/, "")}/api/mercadopago/webhook`;
  const [getResult, postResult] = await Promise.all([
    fetch(endpoint, { method: "GET", cache: "no-store" }).catch(() => null),
    fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-request-id": "provider-check-invalid-signature",
        "x-signature": "ts=123,v1=invalid",
      },
      body: JSON.stringify({ type: "order", data: { id: "provider-check-invalid-signature" } }),
      cache: "no-store",
    }).catch(() => null),
  ]);

  return {
    getStatus: getResult?.status ?? null,
    invalidSignatureStatus: postResult?.status ?? null,
  };
}

function extractDomain(from: string) {
  const match = from.match(/<[^@<>]+@([^<>]+)>/) ?? from.match(/^[^@<>]+@([^<>]+)$/);
  return match?.[1]?.trim().toLowerCase() ?? null;
}

function formatStatus(status: number | null) {
  return status == null ? "HTTP unavailable" : `HTTP ${status}`;
}

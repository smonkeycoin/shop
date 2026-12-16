import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminPageHeader, StatusBadge } from "@/components/admin/AdminUi";
import { formatMoney } from "@/lib/admin/format";
import { getMercadoPagoRuntimeAudit } from "@/lib/payments/mercadopago-runtime-audit";
import { getCurrentAdminProfile } from "@/lib/repositories/adminRepository";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type ProviderAuditPageProps = {
  params: Promise<{ id: string }>;
};

export default async function ProviderAuditPage({ params }: ProviderAuditPageProps) {
  const { id } = await params;
  const { profile, status } = await getCurrentAdminProfile();

  if (status !== "authorized" || !profile) {
    redirect("/admin/login");
  }

  if (profile.role !== "owner" && profile.role !== "admin") {
    redirect("/admin/login?error=unauthorized");
  }

  const supabase = createAdminClient();
  // Payment provider columns were added by migration; generated Supabase types are refreshed separately.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: order, error } = await (supabase as any)
    .from("orders")
    .select("id,order_number,status,payment_status,provider_order_id,total,currency")
    .eq("id", id)
    .single() as { data: ProviderAuditOrder | null; error: Error | null };

  if (error || !order) notFound();
  if (!order.provider_order_id) {
    throw new Error("missing_provider_order_id");
  }

  const audit = await getMercadoPagoRuntimeAudit({
    externalReference: order.id,
    providerOrderId: order.provider_order_id,
  });

  console.info("mercadopago_runtime_np100044_audit", {
    order_number: order.order_number,
    env: audit.env,
    provider_order_id: audit.order.id,
    provider_order_status: audit.order.status,
    provider_order_status_detail: audit.order.statusDetail,
    provider_order_total_amount: audit.order.totalAmount,
    provider_order_total_paid_amount: audit.order.totalPaidAmount,
    provider_order_currency: audit.order.currency,
    provider_order_processing_mode: audit.order.processingMode,
    provider_payment_ids: audit.order.payments.map((payment) => payment.id),
    provider_payment_statuses: audit.order.payments.map((payment) => payment.status),
    provider_payment_details: audit.order.payments.map((payment) => ({
      id: payment.id,
      reference_id: payment.referenceId,
      status: payment.status,
      status_detail: payment.statusDetail,
      amount: payment.amount,
      paid_amount: payment.paidAmount,
      payment_method_id: payment.paymentMethodId,
      payment_method_type: payment.paymentMethodType,
    })),
    order_payment_lookup: audit.orderPaymentLookup,
    numeric_payment_id: audit.numericPaymentId,
    payment_lookup: audit.payment,
    account_id: maskIdentifier(audit.account.id),
    site_id: audit.account.siteId,
    country_id: audit.account.countryId,
    account_status: audit.account.status,
    same_account: audit.sameAccount,
    same_app: audit.sameApp,
    payment_search_ok: audit.search.ok,
    payment_search_total: audit.search.total,
    payment_search_ids: audit.search.matchingPaymentIds,
  });

  const payment = audit.order.payments[0];

  return (
    <>
      <AdminPageHeader title={`${order.order_number} Mercado Pago audit`} eyebrow="Pedidos / Provider">
        <StatusBadge tone={audit.order.status === "processed" ? "success" : "warning"}>
          {audit.order.status ?? "unknown"}
        </StatusBadge>
      </AdminPageHeader>

      <section className="admin-detail-grid">
        <article className="admin-panel">
          <h2>Shop</h2>
          <Row label="Order" value={order.order_number} />
          <Row label="Payment status" value={order.payment_status} />
          <Row label="Fulfillment" value={order.status} />
          <Row label="Shop total" value={formatMoney(order.total)} />
          <Link className="admin-secondary-button" href={`/admin/orders/${order.id}`}>Volver al pedido</Link>
        </article>

        <article className="admin-panel">
          <h2>Environment</h2>
          <Row label="Access Token" value={audit.env.accessTokenMode} />
          <Row label="Public Key" value={audit.env.publicKeyMode} />
          <Row label="Access Token authenticated" value={audit.account.ok ? "yes" : "no"} />
        </article>

        <article className="admin-panel">
          <h2>Account</h2>
          <Row label="Seller/account" value={maskIdentifier(audit.account.id) ?? "-"} />
          <Row label="Site" value={audit.account.siteId ?? "-"} />
          <Row label="Country" value={audit.account.countryId ?? "-"} />
          <Row label="Status" value={audit.account.status ?? "-"} />
          <Row label="Order collector match" value={formatNullableBoolean(audit.sameAccount)} />
          <Row label="Same app" value="unverified" />
        </article>

        <article className="admin-panel">
          <h2>Provider order</h2>
          <Row label="GET" value={audit.order.ok ? "PASS" : `FAIL HTTP ${audit.order.httpStatus ?? "-"}`} />
          <Row label="Order id" value={audit.order.id ?? "-"} />
          <Row label="Status" value={audit.order.status ?? "-"} />
          <Row label="Status detail" value={audit.order.statusDetail ?? "-"} />
          <Row label="Total amount" value={audit.order.totalAmount ?? "-"} />
          <Row label="Total paid amount" value={audit.order.totalPaidAmount ?? "-"} />
          <Row label="Currency" value={audit.order.currency ?? "-"} />
          <Row label="Processing mode" value={audit.order.processingMode ?? "-"} />
        </article>

        <article className="admin-panel">
          <h2>Order payment</h2>
          <Row label="Payment id" value={payment?.id ?? "-"} />
          <Row label="Reference" value={payment?.referenceId ?? "-"} />
          <Row label="Status" value={payment?.status ?? "-"} />
          <Row label="Status detail" value={payment?.statusDetail ?? "-"} />
          <Row label="Amount" value={payment?.amount ?? "-"} />
          <Row label="Paid amount" value={payment?.paidAmount ?? "-"} />
          <Row label="Method" value={payment?.paymentMethodId ?? "-"} />
          <Row label="Type" value={payment?.paymentMethodType ?? "-"} />
        </article>

        <article className="admin-panel">
          <h2>Payment lookup</h2>
          <Row label="GET payment" value={audit.payment?.ok ? "PASS" : `FAIL HTTP ${audit.payment?.httpStatus ?? "-"}`} />
          <Row label="Payment id" value={audit.payment?.id ?? "-"} />
          <Row label="Numeric payment id" value={audit.numericPaymentId ?? "-"} />
          <Row label="Status" value={audit.payment?.status ?? "-"} />
          <Row label="Status detail" value={audit.payment?.statusDetail ?? "-"} />
          <Row label="Amount" value={audit.payment?.amount ?? "-"} />
          <Row label="Paid amount" value={audit.payment?.paidAmount ?? "-"} />
          <Row label="Net received" value={audit.payment?.netReceivedAmount ?? "-"} />
          <Row label="Money release date" value={audit.payment?.moneyReleaseDate ?? "-"} />
          <Row label="Live mode" value={formatNullableBoolean(audit.payment?.liveMode ?? null)} />
        </article>

        <article className="admin-panel">
          <h2>Payment search</h2>
          <Row label="Search" value={audit.search.ok ? "PASS" : `FAIL HTTP ${audit.search.httpStatus ?? "-"}`} />
          <Row label="Total" value={String(audit.search.total ?? "-")} />
          <Row label="Matching ids" value={audit.search.matchingPaymentIds.join(", ") || "-"} />
        </article>
      </section>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="admin-list-row">
      <div>
        <strong>{label}</strong>
        <span>{value}</span>
      </div>
    </div>
  );
}

function formatNullableBoolean(value: boolean | null) {
  if (value === true) return "yes";
  if (value === false) return "no";
  return "unverified";
}

function maskIdentifier(value: string | null) {
  if (!value) return null;
  if (value.length <= 6) return value;
  return `${value.slice(0, 3)}...${value.slice(-3)}`;
}

type ProviderAuditOrder = {
  id: string;
  order_number: string;
  status: string;
  payment_status: string;
  provider_order_id: string | null;
  total: number | string | null;
  currency: string | null;
};

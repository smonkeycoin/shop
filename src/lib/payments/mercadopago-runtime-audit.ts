import "server-only";

const MERCADOPAGO_API_BASE = "https://api.mercadopago.com";

type RuntimeFetchResult = {
  ok: boolean;
  status: number | null;
  body: unknown;
};

export type MercadoPagoRuntimeAudit = {
  env: {
    accessTokenPresent: boolean;
    publicKeyPresent: boolean;
    accessTokenMode: "production" | "test" | "missing" | "unknown";
    publicKeyMode: "production" | "test" | "missing" | "unknown";
  };
  account: {
    ok: boolean;
    httpStatus: number | null;
    id: string | null;
    siteId: string | null;
    countryId: string | null;
    status: string | null;
  };
  order: {
    ok: boolean;
    httpStatus: number | null;
    id: string | null;
    status: string | null;
    statusDetail: string | null;
    totalAmount: string | null;
    totalPaidAmount: string | null;
    currency: string | null;
    countryCode: string | null;
    processingMode: string | null;
    collectorId: string | null;
    payments: MercadoPagoRuntimePayment[];
  };
  payment: MercadoPagoRuntimePaymentLookup | null;
  orderPaymentLookup: MercadoPagoRuntimePaymentLookup | null;
  numericPaymentId: string | null;
  search: {
    ok: boolean;
    httpStatus: number | null;
    total: number | null;
    matchingPaymentIds: string[];
  };
  sameAccount: boolean | null;
  sameApp: boolean | null;
};

type MercadoPagoRuntimePayment = {
  id: string | null;
  referenceId: string | null;
  status: string | null;
  statusDetail: string | null;
  amount: string | null;
  paidAmount: string | null;
  paymentMethodId: string | null;
  paymentMethodType: string | null;
};

type MercadoPagoRuntimePaymentLookup = {
  ok: boolean;
  httpStatus: number | null;
  id: string | null;
  status: string | null;
  statusDetail: string | null;
  amount: string | null;
  paidAmount: string | null;
  currency: string | null;
  collectorId: string | null;
  externalReference: string | null;
  liveMode: boolean | null;
  dateApproved: string | null;
  moneyReleaseDate: string | null;
  netReceivedAmount: string | null;
  totalPaidAmount: string | null;
  paymentMethodId: string | null;
  paymentTypeId: string | null;
};

export async function getMercadoPagoRuntimeAudit({
  externalReference,
  providerOrderId,
}: {
  externalReference: string;
  providerOrderId: string;
}): Promise<MercadoPagoRuntimeAudit> {
  const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
  const publicKey = process.env.NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY;
  const env = {
    accessTokenPresent: Boolean(accessToken),
    publicKeyPresent: Boolean(publicKey),
    accessTokenMode: credentialMode(accessToken),
    publicKeyMode: credentialMode(publicKey),
  };

  const [orderResult, accountResult] = await Promise.all([
    mercadoPagoGet(`/v1/orders/${encodeURIComponent(providerOrderId)}`, accessToken),
    mercadoPagoGet("/users/me", accessToken),
  ]);

  const order = sanitizeOrderResult(orderResult);
  const account = sanitizeAccountResult(accountResult);
  const providerPaymentId = order.payments[0]?.id;
  const [orderPaymentResult, searchResult] = await Promise.all([
    providerPaymentId ? mercadoPagoGet(`/v1/payments/${encodeURIComponent(providerPaymentId)}`, accessToken) : Promise.resolve(null),
    mercadoPagoGet(
      `/v1/payments/search?${new URLSearchParams({
        sort: "date_created",
        criteria: "desc",
        external_reference: externalReference,
        range: "date_created",
        begin_date: "NOW-365DAYS",
        end_date: "NOW",
        limit: "10",
      }).toString()}`,
      accessToken,
    ),
  ]);

  const search = sanitizeSearchResult(searchResult);
  const numericPaymentId = search.matchingPaymentIds.find((id) => id !== providerPaymentId) ?? null;
  const numericPaymentResult = numericPaymentId
    ? await mercadoPagoGet(`/v1/payments/${encodeURIComponent(numericPaymentId)}`, accessToken)
    : null;
  const orderPaymentLookup = orderPaymentResult ? sanitizePaymentResult(orderPaymentResult) : null;
  const numericPayment = numericPaymentResult ? sanitizePaymentResult(numericPaymentResult) : null;
  const payment = numericPayment ?? orderPaymentLookup;
  const sameAccount = account.id && (order.collectorId || payment?.collectorId)
    ? account.id === (order.collectorId ?? payment?.collectorId)
    : null;

  return {
    env,
    account,
    order,
    orderPaymentLookup,
    payment,
    numericPaymentId,
    search,
    sameAccount,
    sameApp: null,
  };
}

async function mercadoPagoGet(path: string, accessToken: string | undefined): Promise<RuntimeFetchResult> {
  if (!accessToken) return { ok: false, status: null, body: null };

  const response = await fetch(`${MERCADOPAGO_API_BASE}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  }).catch(() => null);

  if (!response) return { ok: false, status: null, body: null };
  const body = await response.json().catch(async () => ({ message: await response.text().catch(() => "") }));
  return { ok: response.ok, status: response.status, body };
}

function sanitizeOrderResult(result: RuntimeFetchResult) {
  const body = objectValue(result.body);
  const rawPayments = objectValue(body.transactions).payments;
  const payments = Array.isArray(rawPayments) ? rawPayments : [];

  return {
    ok: result.ok,
    httpStatus: result.status,
    id: safeString(body.id),
    status: safeString(body.status),
    statusDetail: safeString(body.status_detail),
    totalAmount: safeAmount(body.total_amount),
    totalPaidAmount: safeAmount(body.total_paid_amount),
    currency: safeString(body.currency),
    countryCode: safeString(body.country_code),
    processingMode: safeString(body.processing_mode),
    collectorId: safeString(objectValue(body.collector).id),
    payments: payments.map((payment: unknown) => {
      const row = objectValue(payment);
      const method = objectValue(row.payment_method);
      return {
        id: safeString(row.id),
        referenceId: safeString(row.reference_id),
        status: safeString(row.status),
        statusDetail: safeString(row.status_detail),
        amount: safeAmount(row.amount),
        paidAmount: safeAmount(row.paid_amount),
        paymentMethodId: safeString(method.id),
        paymentMethodType: safeString(method.type),
      };
    }) as MercadoPagoRuntimePayment[],
  };
}

function sanitizeAccountResult(result: RuntimeFetchResult) {
  const body = objectValue(result.body);

  return {
    ok: result.ok,
    httpStatus: result.status,
    id: safeString(body.id),
    siteId: safeString(body.site_id),
    countryId: safeString(body.country_id),
    status: safeString(body.status),
  };
}

function sanitizePaymentResult(result: RuntimeFetchResult) {
  const body = objectValue(result.body);
  const details = objectValue(body.transaction_details);

  return {
    ok: result.ok,
    httpStatus: result.status,
    id: safeString(body.id),
    status: safeString(body.status),
    statusDetail: safeString(body.status_detail),
    amount: safeAmount(body.transaction_amount),
    paidAmount: safeAmount(details.total_paid_amount),
    currency: safeString(body.currency_id),
    collectorId: safeString(body.collector_id),
    externalReference: safeString(body.external_reference),
    liveMode: typeof body.live_mode === "boolean" ? body.live_mode : null,
    dateApproved: safeString(body.date_approved),
    moneyReleaseDate: safeString(body.money_release_date),
    netReceivedAmount: safeAmount(details.net_received_amount),
    totalPaidAmount: safeAmount(details.total_paid_amount),
    paymentMethodId: safeString(body.payment_method_id),
    paymentTypeId: safeString(body.payment_type_id),
  };
}

function sanitizeSearchResult(result: RuntimeFetchResult) {
  const body = objectValue(result.body);
  const paging = objectValue(body.paging);
  const results = Array.isArray(body.results) ? body.results : [];

  return {
    ok: result.ok,
    httpStatus: result.status,
    total: typeof paging.total === "number" ? paging.total : null,
    matchingPaymentIds: results.map((item) => safeString(objectValue(item).id)).filter((id): id is string => Boolean(id)).slice(0, 10),
  };
}

function credentialMode(value: string | undefined): "production" | "test" | "missing" | "unknown" {
  if (!value) return "missing";
  if (value.startsWith("APP_USR")) return "production";
  if (value.startsWith("TEST")) return "test";
  return "unknown";
}

function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

function safeString(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return typeof value === "string" && value.trim() ? value.trim().slice(0, 180) : null;
}

function safeAmount(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value.toFixed(2);
  if (typeof value === "string" && value.trim()) return value.trim().slice(0, 60);
  return null;
}

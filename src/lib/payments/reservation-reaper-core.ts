import type { MercadoPagoOrder } from "./mercadopago-order-payload";

export type ReaperSupabaseClient = {
  from: (table: "checkout_sessions" | "payment_attempts") => unknown;
  rpc: (name: "release_expired_checkout_reservations", args: { candidate_order_ids: string[] }) => Promise<{
    data?: {
      releasedOrders?: number;
      releasedUnits?: number;
      skippedPaid?: number;
      skippedProviderPending?: number;
    } | null;
    error?: { message: string } | null;
  }>;
};

type ExpiredSessionRow = {
  order_id: string;
  provider_order_id: string | null;
  orders?: { payment_status?: string | null } | Array<{ payment_status?: string | null }> | null;
};

type LatestAttempt = {
  provider_order_id: string | null;
  status: string | null;
};

export type ReservationReaperSummary = {
  dryRun: boolean;
  scannedExpiredReservations: number;
  releaseCandidates: number;
  releasedOrders: number;
  releasedUnits: number;
  skippedPaid: number;
  skippedProviderPending: number;
  reconciledProviderPaid: number;
  terminalProviderFailuresReleased: number;
  providerApiErrors: number;
  reconciliationFailures: number;
  inventoryReleaseFailures: number;
  actions: Array<{
    orderId: string;
    action: "release" | "skip_provider_pending" | "reconcile_paid" | "skip_paid" | "provider_error" | "reconciliation_error";
    providerOrderId?: string;
    providerStatus?: string;
    providerStatusDetail?: string;
  }>;
};

export type ReaperDependencies = {
  supabase: ReaperSupabaseClient;
  fetchProviderOrder: (providerOrderId: string) => Promise<MercadoPagoOrder>;
  confirmPaidProviderOrder: (providerOrderId: string, providerOrder: MercadoPagoOrder) => Promise<unknown>;
  sanitizeProviderSnapshot: (providerOrder: MercadoPagoOrder) => unknown;
  providerName: string;
  logger?: Pick<Console, "info" | "error">;
};

type QueryLike = {
  select: (columns: string) => QueryLike;
  lte: (column: string, value: string) => QueryLike;
  in: (column: string, values: string[]) => QueryLike | Promise<{ data: unknown[] | null; error: { message: string } | null }>;
  order: (column: string, options: { ascending: boolean }) => Promise<{ data: Array<Record<string, unknown>> | null; error: { message: string } | null }>;
  update: (patch: Record<string, unknown>) => QueryLike;
  eq: (column: string, value: string) => QueryLike | Promise<{ data: unknown[] | null; error: { message: string } | null }>;
};

export async function reapExpiredCheckoutReservationsWithDependencies(
  dependencies: ReaperDependencies,
  options: { dryRun?: boolean } = {},
): Promise<ReservationReaperSummary> {
  const dryRun = Boolean(options.dryRun);
  const summary: ReservationReaperSummary = {
    dryRun,
    scannedExpiredReservations: 0,
    releaseCandidates: 0,
    releasedOrders: 0,
    releasedUnits: 0,
    skippedPaid: 0,
    skippedProviderPending: 0,
    reconciledProviderPaid: 0,
    terminalProviderFailuresReleased: 0,
    providerApiErrors: 0,
    reconciliationFailures: 0,
    inventoryReleaseFailures: 0,
    actions: [],
  };

  const candidates = await loadExpiredCandidates(dependencies.supabase);
  summary.scannedExpiredReservations = candidates.length;

  const releaseableOrderIds: string[] = [];

  for (const candidate of candidates) {
    if (candidate.paymentStatus === "paid" || candidate.attemptStatus === "paid") {
      summary.skippedPaid += 1;
      summary.actions.push({ orderId: candidate.orderId, action: "skip_paid" });
      continue;
    }

    if (!candidate.providerOrderId) {
      releaseableOrderIds.push(candidate.orderId);
      summary.actions.push({ orderId: candidate.orderId, action: "release" });
      continue;
    }

    let providerOrder: MercadoPagoOrder;
    try {
      providerOrder = await dependencies.fetchProviderOrder(candidate.providerOrderId);
    } catch (error) {
      summary.providerApiErrors += 1;
      summary.actions.push({ orderId: candidate.orderId, action: "provider_error", providerOrderId: candidate.providerOrderId });
      dependencies.logger?.error?.("[checkout:reaper:provider_error]", {
        orderId: candidate.orderId,
        providerOrderId: candidate.providerOrderId,
        error: error instanceof Error ? error.message : "unknown_error",
      });
      continue;
    }

    const status = getProviderStatusDetail(providerOrder);

    if (!dryRun) {
      const statusUpdate = ((dependencies.supabase.from("payment_attempts") as QueryLike)
        .update({
          provider_status: status.status,
          provider_status_detail: status.statusDetail,
          response_snapshot: dependencies.sanitizeProviderSnapshot(providerOrder),
        })
        .eq("order_id", candidate.orderId) as QueryLike);
      await statusUpdate.eq("provider", dependencies.providerName);
    }

    if (isProviderPaid(providerOrder)) {
      summary.actions.push({
        orderId: candidate.orderId,
        action: "reconcile_paid",
        providerOrderId: candidate.providerOrderId,
        providerStatus: status.status,
        providerStatusDetail: status.statusDetail,
      });

      if (dryRun) {
        summary.reconciledProviderPaid += 1;
        continue;
      }

      try {
        await dependencies.confirmPaidProviderOrder(candidate.providerOrderId, providerOrder);
        summary.reconciledProviderPaid += 1;
      } catch (error) {
        summary.reconciliationFailures += 1;
        summary.actions.push({
          orderId: candidate.orderId,
          action: "reconciliation_error",
          providerOrderId: candidate.providerOrderId,
          providerStatus: status.status,
          providerStatusDetail: status.statusDetail,
        });
        dependencies.logger?.error?.("[checkout:reaper:reconciliation_error]", {
          orderId: candidate.orderId,
          providerOrderId: candidate.providerOrderId,
          error: error instanceof Error ? error.message : "unknown_error",
        });
      }
      continue;
    }

    if (isProviderTerminalFailure(status.status, status.statusDetail)) {
      if (!dryRun) {
        const failureUpdate = ((dependencies.supabase.from("payment_attempts") as QueryLike)
          .update({ status: "failed", error_message: "checkout_session_expired_provider_rejected" })
          .eq("order_id", candidate.orderId) as QueryLike);
        await failureUpdate.eq("provider", dependencies.providerName);
      }
      releaseableOrderIds.push(candidate.orderId);
      summary.terminalProviderFailuresReleased += 1;
      summary.actions.push({
        orderId: candidate.orderId,
        action: "release",
        providerOrderId: candidate.providerOrderId,
        providerStatus: status.status,
        providerStatusDetail: status.statusDetail,
      });
      continue;
    }

    summary.skippedProviderPending += 1;
    summary.actions.push({
      orderId: candidate.orderId,
      action: "skip_provider_pending",
      providerOrderId: candidate.providerOrderId,
      providerStatus: status.status,
      providerStatusDetail: status.statusDetail,
    });
  }

  summary.releaseCandidates = releaseableOrderIds.length;

  if (releaseableOrderIds.length && !dryRun) {
    const releaseResult = await dependencies.supabase.rpc("release_expired_checkout_reservations", {
      candidate_order_ids: releaseableOrderIds,
    });
    if (releaseResult.error) {
      summary.inventoryReleaseFailures += 1;
      dependencies.logger?.error?.("[checkout:reaper:release_error]", { error: releaseResult.error.message });
      throw releaseResult.error;
    }

    summary.releasedOrders = Number(releaseResult.data?.releasedOrders ?? 0);
    summary.releasedUnits = Number(releaseResult.data?.releasedUnits ?? 0);
    summary.skippedPaid += Number(releaseResult.data?.skippedPaid ?? 0);
    summary.skippedProviderPending += Number(releaseResult.data?.skippedProviderPending ?? 0);
  }

  dependencies.logger?.info?.("[checkout:reaper:summary]", {
    dryRun: summary.dryRun,
    scannedExpiredReservations: summary.scannedExpiredReservations,
    releaseCandidates: summary.releaseCandidates,
    releasedOrders: summary.releasedOrders,
    releasedUnits: summary.releasedUnits,
    skippedPaid: summary.skippedPaid,
    skippedProviderPending: summary.skippedProviderPending,
    reconciledProviderPaid: summary.reconciledProviderPaid,
    terminalProviderFailuresReleased: summary.terminalProviderFailuresReleased,
    providerApiErrors: summary.providerApiErrors,
    reconciliationFailures: summary.reconciliationFailures,
    inventoryReleaseFailures: summary.inventoryReleaseFailures,
  });

  return summary;
}

async function loadExpiredCandidates(supabase: ReaperSupabaseClient) {
  const sessionsQuery = (supabase.from("checkout_sessions") as QueryLike)
    .select(`
      order_id,
      provider_order_id,
      orders!inner(id,payment_status)
    `)
    .lte("expires_at", new Date().toISOString())
    .in("status", ["pending", "submitted", "failed", "cancelled", "expired"]);
  const { data, error } = await sessionsQuery as { data: unknown[] | null; error: { message: string } | null };
  if (error) throw error;

  const sessionRows = (data ?? []) as ExpiredSessionRow[];
  const orderIds = sessionRows.map((row) => row.order_id);
  const attemptsByOrderId = await getAttemptsByOrderId(supabase, orderIds);

  return sessionRows.map((row) => {
    const order = Array.isArray(row.orders) ? row.orders[0] : row.orders;
    const latestAttempt = attemptsByOrderId.get(row.order_id);
    const providerOrderId = stringOrNull(row.provider_order_id) ?? latestAttempt?.provider_order_id ?? null;

    return {
      orderId: row.order_id,
      providerOrderId,
      paymentStatus: String(order?.payment_status ?? ""),
      attemptStatus: latestAttempt?.status ?? null,
    };
  });
}

async function getAttemptsByOrderId(supabase: ReaperSupabaseClient, orderIds: string[]) {
  if (!orderIds.length) return new Map<string, LatestAttempt>();

  const attemptsQuery = ((supabase.from("payment_attempts") as QueryLike)
    .select("order_id,provider_order_id,status,created_at")
    .in("order_id", orderIds) as QueryLike);
  const { data, error } = await attemptsQuery
    .order("created_at", { ascending: false });
  if (error) throw error;

  const map = new Map<string, LatestAttempt>();
  for (const attempt of data ?? []) {
    const orderId = String(attempt.order_id ?? "");
    if (orderId && !map.has(orderId)) {
      map.set(orderId, {
        provider_order_id: stringOrNull(attempt.provider_order_id),
        status: stringOrNull(attempt.status),
      });
    }
  }

  return map;
}

function getProviderStatusDetail(order: MercadoPagoOrder) {
  const payment = order.transactions?.payments?.[0];
  return {
    status: order.status ?? payment?.status ?? "unknown",
    statusDetail: order.status_detail ?? payment?.status_detail ?? "unknown",
  };
}

function isProviderPaid(order: MercadoPagoOrder) {
  const payments = order.transactions?.payments ?? [];
  const hasAccreditedPayment = payments.some(
    (payment) => payment.status === "processed" && payment.status_detail === "accredited",
  );

  return (order.status === "processed" && order.status_detail === "accredited") || hasAccreditedPayment;
}

function stringOrNull(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function isProviderTerminalFailure(status: string, statusDetail: string) {
  const normalizedStatus = status.toLowerCase();
  const normalizedDetail = statusDetail.toLowerCase();
  return (
    normalizedStatus === "failed" ||
    normalizedStatus === "cancelled" ||
    normalizedStatus === "rejected" ||
    normalizedDetail.startsWith("cc_rejected") ||
    normalizedDetail.includes("rejected")
  );
}

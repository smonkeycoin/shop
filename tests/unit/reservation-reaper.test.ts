import assert from "node:assert/strict";
import test from "node:test";

import { reapExpiredCheckoutReservationsWithDependencies } from "../../src/lib/payments/reservation-reaper-core";

type TableName = "checkout_sessions" | "payment_attempts";

function providerOrder(status: string, statusDetail: string, id = "mp-order") {
  return {
    id,
    status,
    status_detail: statusDetail,
    external_reference: "order-id",
    total_amount: "838.00",
    currency: "MXN",
    transactions: {
      payments: [
        {
          id: `${id}-payment`,
          status,
          status_detail: statusDetail,
          amount: "838.00",
        },
      ],
    },
  };
}

test("dry-run inspects candidates without mutating payment attempts or inventory", async () => {
  const supabase = createFakeSupabase({
    sessions: [{ order_id: "order-1", provider_order_id: null, orders: { payment_status: "pending_payment" } }],
    attempts: [],
    releaseData: { releasedOrders: 1, releasedUnits: 1, skippedPaid: 0, skippedProviderPending: 0 },
  });

  const result = await reapExpiredCheckoutReservationsWithDependencies({
    supabase,
    fetchProviderOrder: async () => providerOrder("processed", "pending"),
    confirmPaidProviderOrder: async () => null,
    sanitizeProviderSnapshot: () => ({}),
    providerName: "mercadopago",
    logger: silentLogger,
  }, { dryRun: true });

  assert.equal(result.scannedExpiredReservations, 1);
  assert.equal(result.releaseCandidates, 1);
  assert.equal(result.releasedOrders, 0);
  assert.equal(supabase.mutations.length, 0);
  assert.equal(supabase.rpcCalls.length, 0);
});

test("stale checkout without provider payment releases normally and repeated execution is idempotent", async () => {
  const supabase = createFakeSupabase({
    sessions: [{ order_id: "order-1", provider_order_id: null, orders: { payment_status: "pending_payment" } }],
    attempts: [],
    releaseData: { releasedOrders: 1, releasedUnits: 1, skippedPaid: 0, skippedProviderPending: 0 },
  });

  const first = await reapExpiredCheckoutReservationsWithDependencies({
    supabase,
    fetchProviderOrder: async () => providerOrder("processed", "pending"),
    confirmPaidProviderOrder: async () => null,
    sanitizeProviderSnapshot: () => ({}),
    providerName: "mercadopago",
    logger: silentLogger,
  });
  supabase.sessions = [];
  supabase.releaseData = { releasedOrders: 0, releasedUnits: 0, skippedPaid: 0, skippedProviderPending: 0 };
  const second = await reapExpiredCheckoutReservationsWithDependencies({
    supabase,
    fetchProviderOrder: async () => providerOrder("processed", "pending"),
    confirmPaidProviderOrder: async () => null,
    sanitizeProviderSnapshot: () => ({}),
    providerName: "mercadopago",
    logger: silentLogger,
  });

  assert.equal(first.releasedOrders, 1);
  assert.equal(first.releasedUnits, 1);
  assert.deepEqual(supabase.rpcCalls[0].args.candidate_order_ids, ["order-1"]);
  assert.equal(second.scannedExpiredReservations, 0);
  assert.equal(second.releasedOrders, 0);
});

test("paid/accredited orders reconcile instead of releasing inventory", async () => {
  const supabase = createFakeSupabase({
    sessions: [{ order_id: "order-1", provider_order_id: "mp-paid", orders: { payment_status: "pending_payment" } }],
    attempts: [{ order_id: "order-1", provider_order_id: "mp-paid", status: "submitted", created_at: "2026-08-27T00:00:00Z" }],
  });
  const confirmed: string[] = [];

  const result = await reapExpiredCheckoutReservationsWithDependencies({
    supabase,
    fetchProviderOrder: async () => providerOrder("processed", "accredited", "mp-paid"),
    confirmPaidProviderOrder: async (providerOrderId) => {
      confirmed.push(providerOrderId);
    },
    sanitizeProviderSnapshot: () => ({}),
    providerName: "mercadopago",
    logger: silentLogger,
  });

  assert.equal(result.reconciledProviderPaid, 1);
  assert.equal(result.releaseCandidates, 0);
  assert.equal(supabase.rpcCalls.length, 0);
  assert.deepEqual(confirmed, ["mp-paid"]);
});

test("provider pending stays reserved", async () => {
  const supabase = createFakeSupabase({
    sessions: [{ order_id: "order-1", provider_order_id: "mp-pending", orders: { payment_status: "pending_payment" } }],
    attempts: [{ order_id: "order-1", provider_order_id: "mp-pending", status: "submitted", created_at: "2026-08-27T00:00:00Z" }],
  });

  const result = await reapExpiredCheckoutReservationsWithDependencies({
    supabase,
    fetchProviderOrder: async () => providerOrder("processed", "pending", "mp-pending"),
    confirmPaidProviderOrder: async () => null,
    sanitizeProviderSnapshot: () => ({}),
    providerName: "mercadopago",
    logger: silentLogger,
  });

  assert.equal(result.skippedProviderPending, 1);
  assert.equal(result.releaseCandidates, 0);
  assert.equal(supabase.rpcCalls.length, 0);
});

test("terminal failed provider payment releases once", async () => {
  const supabase = createFakeSupabase({
    sessions: [{ order_id: "order-1", provider_order_id: "mp-failed", orders: { payment_status: "pending_payment" } }],
    attempts: [{ order_id: "order-1", provider_order_id: "mp-failed", status: "submitted", created_at: "2026-08-27T00:00:00Z" }],
    releaseData: { releasedOrders: 1, releasedUnits: 1, skippedPaid: 0, skippedProviderPending: 0 },
  });

  const result = await reapExpiredCheckoutReservationsWithDependencies({
    supabase,
    fetchProviderOrder: async () => providerOrder("failed", "cc_rejected_other_reason", "mp-failed"),
    confirmPaidProviderOrder: async () => null,
    sanitizeProviderSnapshot: () => ({}),
    providerName: "mercadopago",
    logger: silentLogger,
  });

  assert.equal(result.terminalProviderFailuresReleased, 1);
  assert.equal(result.releasedOrders, 1);
  assert.equal(supabase.rpcCalls.length, 1);
});

test("reconciliation failure does not release a provider-paid order", async () => {
  const supabase = createFakeSupabase({
    sessions: [{ order_id: "order-1", provider_order_id: "mp-paid", orders: { payment_status: "pending_payment" } }],
    attempts: [{ order_id: "order-1", provider_order_id: "mp-paid", status: "submitted", created_at: "2026-08-27T00:00:00Z" }],
  });

  const result = await reapExpiredCheckoutReservationsWithDependencies({
    supabase,
    fetchProviderOrder: async () => providerOrder("processed", "accredited", "mp-paid"),
    confirmPaidProviderOrder: async () => {
      throw new Error("db_timeout");
    },
    sanitizeProviderSnapshot: () => ({}),
    providerName: "mercadopago",
    logger: silentLogger,
  });

  assert.equal(result.reconciliationFailures, 1);
  assert.equal(result.releaseCandidates, 0);
  assert.equal(supabase.rpcCalls.length, 0);
});

test("concurrent callers delegate duplicate-release protection to the idempotent RPC", async () => {
  const supabase = createFakeSupabase({
    sessions: [{ order_id: "order-1", provider_order_id: null, orders: { payment_status: "pending_payment" } }],
    attempts: [],
    releaseData: { releasedOrders: 1, releasedUnits: 1, skippedPaid: 0, skippedProviderPending: 0 },
  });

  await Promise.all([
    reapExpiredCheckoutReservationsWithDependencies({
      supabase,
      fetchProviderOrder: async () => providerOrder("processed", "pending"),
      confirmPaidProviderOrder: async () => null,
      sanitizeProviderSnapshot: () => ({}),
      providerName: "mercadopago",
      logger: silentLogger,
    }),
    reapExpiredCheckoutReservationsWithDependencies({
      supabase,
      fetchProviderOrder: async () => providerOrder("processed", "pending"),
      confirmPaidProviderOrder: async () => null,
      sanitizeProviderSnapshot: () => ({}),
      providerName: "mercadopago",
      logger: silentLogger,
    }),
  ]);

  assert.equal(supabase.rpcCalls.length, 2);
  assert.deepEqual(supabase.rpcCalls.map((call) => call.name), [
    "release_expired_checkout_reservations",
    "release_expired_checkout_reservations",
  ]);
});

const silentLogger = {
  info() {},
  error() {},
};

function createFakeSupabase(input: {
  sessions: Array<Record<string, unknown>>;
  attempts: Array<Record<string, unknown>>;
  releaseData?: Record<string, number>;
}) {
  return {
    sessions: input.sessions,
    attempts: input.attempts,
    releaseData: input.releaseData ?? { releasedOrders: 0, releasedUnits: 0, skippedPaid: 0, skippedProviderPending: 0 },
    mutations: [] as Array<{ table: TableName; patch: Record<string, unknown> }>,
    rpcCalls: [] as Array<{ name: string; args: { candidate_order_ids: string[] } }>,
    from(table: TableName) {
      return new FakeQuery(this, table);
    },
    async rpc(name: string, args: { candidate_order_ids: string[] }) {
      this.rpcCalls.push({ name, args });
      return { data: this.releaseData, error: null };
    },
  };
}

class FakeQuery {
  private patch: Record<string, unknown> | null = null;

  constructor(
    private readonly supabase: ReturnType<typeof createFakeSupabase>,
    private readonly table: TableName,
  ) {}

  select() {
    return this;
  }

  lte() {
    return this;
  }

  in() {
    if (this.table === "checkout_sessions") {
      return Promise.resolve({ data: this.supabase.sessions, error: null });
    }
    return this;
  }

  order() {
    return Promise.resolve({ data: this.supabase.attempts, error: null });
  }

  update(patch: Record<string, unknown>) {
    this.patch = patch;
    return this;
  }

  eq() {
    if (this.patch) {
      this.supabase.mutations.push({ table: this.table, patch: this.patch });
    }
    return this;
  }
}

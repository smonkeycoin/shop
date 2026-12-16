import assert from "node:assert/strict";
import test from "node:test";

import { calculatePaidOrderFinancialMetrics } from "../../src/lib/admin/financial-metrics";

test("separates product sales, shipping collected, and total collected", () => {
  const metrics = calculatePaidOrderFinancialMetrics([
    { subtotal: 649, shipping: 189, total: 838 },
  ]);

  assert.equal(metrics.productSales, 649);
  assert.equal(metrics.shippingCollected, 189);
  assert.equal(metrics.totalCollected, 838);
  assert.equal(metrics.productAverageTicket, 649);
});

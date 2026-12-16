import assert from "node:assert/strict";
import test from "node:test";

import { nextEmailAttemptCount } from "../../src/lib/payments/email-event-idempotency";

test("starts order confirmation attempts at one", () => {
  assert.equal(nextEmailAttemptCount(null), 1);
  assert.equal(nextEmailAttemptCount(undefined), 1);
});

test("increments existing order confirmation attempts without duplicating sent no-ops", () => {
  assert.equal(nextEmailAttemptCount(1), 2);
  assert.equal(nextEmailAttemptCount("2"), 3);
});

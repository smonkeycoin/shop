import assert from "node:assert/strict";
import test from "node:test";

import { resolveAdminOrderAlertRecipients } from "../../src/lib/payments/admin-order-alert-recipients";

test("resolves Melissa, Karina, and Trino from server-side admin truth", () => {
  const recipients = resolveAdminOrderAlertRecipients([
    { email: "melissa.ig.mo@gmail.com", is_active: true },
    { email: "karina.iglesiaz@gmail.com", is_active: true },
    { email: "trinopc1@gmail.com", is_active: true },
  ]);

  assert.deepEqual(recipients.map((recipient) => recipient.label), ["Melissa", "Karina", "Trino"]);
  assert.deepEqual(recipients.map((recipient) => recipient.email), [
    "melissa.ig.mo@gmail.com",
    "karina.iglesiaz@gmail.com",
    "trinopc1@gmail.com",
  ]);
  assert.equal(recipients.every((recipient) => recipient.source === "admin_profiles"), true);
});

test("falls back to the admin allowlist before profiles exist and skips inactive profiles", () => {
  const recipients = resolveAdminOrderAlertRecipients([
    { email: "karina.iglesiaz@gmail.com", is_active: false },
  ]);

  assert.deepEqual(recipients.map((recipient) => recipient.email), [
    "melissa.ig.mo@gmail.com",
    "trinopc1@gmail.com",
  ]);
  assert.equal(recipients[0].source, "admin_allowlist");
});

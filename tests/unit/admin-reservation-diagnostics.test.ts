import assert from "node:assert/strict";
import test from "node:test";

import { isReservationDiagnosticSchemaError } from "../../src/lib/admin/reservation-diagnostics";

test("classifies reservation diagnostic schema-cache errors as optional admin diagnostics", () => {
  assert.equal(isReservationDiagnosticSchemaError({ code: "PGRST204", message: "Could not find the 'expires_at' column" }), true);
  assert.equal(isReservationDiagnosticSchemaError({ code: "PGRST200", message: "Could not find a relationship in the schema cache" }), true);
  assert.equal(isReservationDiagnosticSchemaError({ message: "column order_inventory_allocations.expires_at does not exist" }), true);
});

test("does not classify normal data loader failures as optional reservation diagnostics", () => {
  assert.equal(isReservationDiagnosticSchemaError({ code: "42501", message: "permission denied for table inventory" }), false);
  assert.equal(isReservationDiagnosticSchemaError({ message: "connection timeout" }), false);
});

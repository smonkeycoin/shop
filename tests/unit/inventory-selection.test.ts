import assert from "node:assert/strict";
import test from "node:test";

import { selectOperationalInventoryRows } from "../../src/lib/admin/inventory-selection";

test("uses variant inventory rows for Vortex products and ignores legacy product-level zero rows", () => {
  const rows = [
    { id: "ladybug-legacy", product_id: "ladybug", variant_id: null, quantity_on_hand: 0, quantity_reserved: 0 },
    { id: "ladybug-variant", product_id: "ladybug", variant_id: "ladybug-default", quantity_on_hand: 4, quantity_reserved: 0 },
    { id: "frog-legacy", product_id: "frog", variant_id: null, quantity_on_hand: 0, quantity_reserved: 0 },
    { id: "frog-variant", product_id: "frog", variant_id: "frog-default", quantity_on_hand: 4, quantity_reserved: 0 },
    { id: "mouthpiece-legacy", product_id: "mouthpiece", variant_id: null, quantity_on_hand: 0, quantity_reserved: 0 },
    { id: "mouthpiece-variant", product_id: "mouthpiece", variant_id: "mouthpiece-default", quantity_on_hand: 4, quantity_reserved: 0 },
    { id: "pacifier-legacy", product_id: "pacifier", variant_id: null, quantity_on_hand: 0, quantity_reserved: 0 },
    { id: "pacifier-variant", product_id: "pacifier", variant_id: "pacifier-default", quantity_on_hand: 10, quantity_reserved: 0 },
  ];

  const selected = selectOperationalInventoryRows(rows, [
    { product_id: "ladybug" },
    { product_id: "frog" },
    { product_id: "mouthpiece" },
    { product_id: "pacifier" },
  ]);

  assert.deepEqual(selected.map((row) => row.id), [
    "ladybug-variant",
    "frog-variant",
    "mouthpiece-variant",
    "pacifier-variant",
  ]);
  assert.deepEqual(selected.map((row) => row.quantity_on_hand), [4, 4, 4, 10]);
});

test("keeps QA product-level inventory isolated when it has no variants", () => {
  const rows = [
    { id: "qa", product_id: "qa-product", variant_id: null, quantity_on_hand: 2, quantity_reserved: 2 },
    { id: "frog-legacy", product_id: "frog", variant_id: null, quantity_on_hand: 0, quantity_reserved: 0 },
    { id: "frog-variant", product_id: "frog", variant_id: "frog-default", quantity_on_hand: 4, quantity_reserved: 0 },
  ];

  const selected = selectOperationalInventoryRows(rows, [{ product_id: "frog" }]);

  assert.deepEqual(selected.map((row) => row.id), ["qa", "frog-variant"]);
  assert.equal(selected.find((row) => row.id === "qa")?.quantity_reserved, 2);
  assert.equal(selected.find((row) => row.id === "frog-variant")?.quantity_on_hand, 4);
});

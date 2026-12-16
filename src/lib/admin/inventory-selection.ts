export function selectOperationalInventoryRows<TRow extends { product_id: string; variant_id: string | null }>(
  rows: TRow[],
  variants: Array<{ product_id: string }>,
) {
  const productsWithVariants = new Set(variants.map((variant) => variant.product_id));
  return rows.filter((row) => row.variant_id || !productsWithVariants.has(row.product_id));
}

export type PaidOrderMoney = {
  subtotal?: number | string | null;
  shipping?: number | string | null;
  total?: number | string | null;
};

export function calculatePaidOrderFinancialMetrics(orders: PaidOrderMoney[]) {
  const productSales = orders.reduce((sum, order) => sum + Number(order.subtotal ?? 0), 0);
  const shippingCollected = orders.reduce((sum, order) => sum + Number(order.shipping ?? 0), 0);
  const totalCollected = orders.reduce((sum, order) => sum + Number(order.total ?? 0), 0);

  return {
    productSales,
    shippingCollected,
    totalCollected,
    productAverageTicket: orders.length ? productSales / orders.length : 0,
  };
}

import type { TransactionalEmailOrder } from "./transactional-templates";

export function createEmailPreviewOrder(overrides: Partial<TransactionalEmailOrder> = {}): TransactionalEmailOrder {
  return {
    id: "preview-order",
    orderNumber: "NP-100044",
    createdAt: "2026-08-17T16:35:35.000Z",
    subtotal: 798,
    shipping: 0,
    total: 798,
    currency: "MXN",
    shippingZone: "cancun_local",
    carrier: null,
    trackingNumber: null,
    trackingUrl: null,
    customer: {
      firstName: "trino",
      lastName: "de la torre",
      email: "cliente@example.com",
    },
    address: {
      firstName: "trino",
      lastName: "de la torre",
      street: "Av. Bonampak",
      exteriorNumber: "120",
      interiorNumber: "302",
      neighborhood: "Centro",
      postalCode: "77500",
      city: "Cancún",
      state: "Quintana Roo",
      country: "México",
      deliveryReferences: "Recepción principal, preguntar por administración.",
    },
    items: [
      {
        name: "Vortex Felix Frog",
        sku: "VTX-FROG",
        quantity: 1,
        unitPrice: 649,
        total: 649,
        imageUrl: "https://shop.neumopractice.com/products/vortex/vortex-spacer-baby-mask-cutout-reference.png",
      },
      {
        name: "Chupón Nebulizador Vortex",
        sku: "VTX-PACIFIER",
        quantity: 1,
        unitPrice: 149,
        total: 149,
        imageUrl: null,
      },
    ],
    ...overrides,
  };
}

import { commerceConfig } from "@/config/commerce";
import type { Bundle, Product, ProductVariant, StockStatus } from "@/types/commerce";

export function formatPrice(price: number, currency: Product["currency"] = commerceConfig.currency) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency,
  }).format(price);
}

export function calculateMargin(retailPrice?: number | null, cost?: number | null) {
  if (!retailPrice || cost == null || cost <= 0) {
    return null;
  }

  return ((retailPrice - cost) / retailPrice) * 100;
}

export function calculateMarkup(retailPrice?: number | null, cost?: number | null) {
  if (!retailPrice || cost == null || cost <= 0) {
    return null;
  }

  return ((retailPrice - cost) / cost) * 100;
}

export function calculateBundleSavings(bundle: Pick<Bundle, "retailPrice" | "compareAtPrice">) {
  if (!bundle.compareAtPrice || bundle.compareAtPrice <= bundle.retailPrice) {
    return 0;
  }

  return bundle.compareAtPrice - bundle.retailPrice;
}

export function getStockStatus(input: {
  stockStatus?: StockStatus;
  stockQuantity?: number;
  reorderPoint?: number;
}): StockStatus {
  if (input.stockStatus === "preorder") {
    return "preorder";
  }

  if (typeof input.stockQuantity !== "number") {
    return input.stockStatus ?? "preorder";
  }

  if (input.stockQuantity === 0) {
    return "out_of_stock";
  }

  if (input.stockQuantity <= (input.reorderPoint ?? 0)) {
    return "low_stock";
  }

  return "in_stock";
}

export function getVariantStockStatus(product: Product, variant?: ProductVariant): StockStatus {
  if (!variant) {
    return getStockStatus(product);
  }

  if (!variant.available) {
    return "out_of_stock";
  }

  return getStockStatus({
    stockStatus: product.stockStatus,
    stockQuantity: variant.stockQuantity ?? product.stockQuantity,
    reorderPoint: product.reorderPoint,
  });
}

export function getPublicStockLabel(status: StockStatus) {
  const labels: Record<StockStatus, { label: string; tone: "green" | "yellow" | "red" | "blue" }> = {
    in_stock: { label: "Disponible", tone: "green" },
    low_stock: { label: "Pocas piezas", tone: "yellow" },
    out_of_stock: { label: "Agotado", tone: "red" },
    preorder: { label: "Disponible sobre pedido", tone: "blue" },
  };

  return labels[status];
}

export type ShippingSettings = {
  localShippingCity: string;
  localShippingCost: number;
  nationalShippingCost: number;
  localShippingEnabled: boolean;
};

export type ShippingZone = "cancun_local" | "national";

export type ShippingQuote =
  | {
      status: "missing_address";
      shippingCost: null;
      shippingAmountCents: null;
      shippingMethod: null;
      shippingZone: null;
      title: "Método de envío";
      description: "Agrega tu ciudad para calcular el envío.";
      total: null;
    }
  | {
      status: "ready";
      shippingCost: number;
      shippingAmountCents: number;
      shippingMethod: "Entrega local" | "DHL Express" | "Envío gratis";
      shippingZone: ShippingZone | "free_product";
      shippingReason: "free_product" | "standard_local" | "standard_national";
      title: "ENVÍO LOCAL CANCÚN" | "ENVÍO NACIONAL" | "ENVÍO GRATIS";
      description: "Entrega local en Cancún." | "Entrega estimada: 2–5 días hábiles según destino." | "Este pedido tiene envío gratis.";
      total: number;
    };

export const defaultShippingSettings: ShippingSettings = {
  localShippingCity: commerceConfig.localShippingCity,
  localShippingCost: commerceConfig.localShippingCost,
  nationalShippingCost: commerceConfig.nationalShippingCost,
  localShippingEnabled: true,
};

export function normalizeShippingCity(city?: string | null) {
  return (city ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase();
}

export function isCancunShippingCity(city?: string | null, settings: ShippingSettings = defaultShippingSettings) {
  return settings.localShippingEnabled && normalizeShippingCity(city) === normalizeShippingCity(settings.localShippingCity);
}

export function calculateShipping(
  subtotal: number,
  address?: string | { city?: string | null; state?: string | null; postalCode?: string | null } | null,
  settings: ShippingSettings = defaultShippingSettings,
  options: { allItemsFreeShipping?: boolean } = {},
): ShippingQuote {
  const city = typeof address === "string" ? address : address?.city;

  if (subtotal > 0 && options.allItemsFreeShipping) {
    return {
      status: "ready",
      shippingCost: 0,
      shippingAmountCents: 0,
      shippingMethod: "Envío gratis",
      shippingZone: "free_product",
      shippingReason: "free_product",
      title: "ENVÍO GRATIS",
      description: "Este pedido tiene envío gratis.",
      total: subtotal,
    };
  }

  if (!city?.trim()) {
    return {
      status: "missing_address",
      shippingCost: null,
      shippingAmountCents: null,
      shippingMethod: null,
      shippingZone: null,
      title: "Método de envío",
      description: "Agrega tu ciudad para calcular el envío.",
      total: null,
    };
  }

  const local = isCancunShippingCity(city, settings);
  const shippingCost = subtotal === 0 ? 0 : local ? settings.localShippingCost : settings.nationalShippingCost;

  return {
    status: "ready",
    shippingCost,
    shippingAmountCents: Math.round(shippingCost * 100),
    shippingMethod: local ? "Entrega local" : "DHL Express",
    shippingZone: local ? "cancun_local" : "national",
    shippingReason: local ? "standard_local" : "standard_national",
    title: local ? "ENVÍO LOCAL CANCÚN" : "ENVÍO NACIONAL",
    description: local ? "Entrega local en Cancún." : "Entrega estimada: 2–5 días hábiles según destino.",
    total: subtotal + shippingCost,
  };
}

export function getProductDisplayPrice(product: Product, variant?: ProductVariant) {
  return variant?.retailPrice ?? product.retailPrice;
}

export function isProductPurchasable(product: Product, variant?: ProductVariant) {
  return getProductDisplayPrice(product, variant) > 0 && getVariantStockStatus(product, variant) !== "out_of_stock";
}

"use server";

import { createPublicServerClient } from "@/lib/supabase/public-server";
import { prepareMercadoPagoCheckout } from "@/lib/payments/checkout-service";
import { getMercadoPagoPublicKey, MERCADOPAGO_PROVIDER } from "@/lib/payments/mercadopago";
import {
  isCancunLocalAddress,
  validateLocalDeliveryLocation,
  type DeliveryLocationSnapshot,
} from "@/lib/delivery-location";
import type { CartItem } from "@/components/shop/ShopProvider";

type CheckoutCustomerInput = {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
};

type CheckoutAddressInput = {
  street: string;
  exteriorNumber: string;
  interiorNumber?: string;
  neighborhood: string;
  postalCode: string;
  city: string;
  state: string;
  references?: string;
  deliveryLocation?: DeliveryLocationSnapshot;
};

type CheckoutOrderInput = {
  customer: CheckoutCustomerInput;
  shippingAddress: CheckoutAddressInput;
  items: CartItem[];
  whatsappOptIn: boolean;
  customerNotes?: string;
};

export async function createCheckoutOrderAction(input: CheckoutOrderInput) {
  const supabase = createPublicServerClient();
  const checkoutMode = process.env.PAYMENT_PROVIDER || process.env.CHECKOUT_MODE || process.env.NEXT_PUBLIC_CHECKOUT_MODE || "demo";
  const isTest = process.env.NODE_ENV !== "production" || process.env.VERCEL_ENV !== "production" || checkoutMode !== MERCADOPAGO_PROVIDER;
  let items;
  try {
    items = await resolveCheckoutItems(supabase, input.items);
  } catch (error) {
    return {
      ok: false as const,
      error: getCheckoutErrorMessage(error instanceof Error ? error.message : "product_unavailable"),
      code: "cart_mapping_failed",
    };
  }
  const customer = sanitizeCustomer(input.customer);
  const shippingAddress = sanitizeAddress(input.shippingAddress);

  if (!shippingAddress.city) {
    return {
      ok: false as const,
      error: "Agrega tu ciudad para calcular el envío.",
      code: "shipping_city_required",
    };
  }

  const localAddress = isCancunLocalAddress({ city: shippingAddress.city, state: shippingAddress.state });
  const allFreeShipping = await areAllItemsFreeShipping(supabase, items);
  const localLocationValidation = validateLocalDeliveryLocation({
    address: shippingAddress,
    location: shippingAddress.deliveryLocation,
    mapsEnabled: Boolean(process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY),
    shippingZone: localAddress && !allFreeShipping ? "cancun_local" : null,
  });

  if (!localLocationValidation.ok) {
    return {
      ok: false as const,
      error: localLocationValidation.message,
      code: localLocationValidation.code,
    };
  }

  if (checkoutMode !== MERCADOPAGO_PROVIDER) {
    return {
      ok: false as const,
      error: "Mercado Pago no esta configurado para aceptar pagos.",
      code: "payment_provider_not_configured",
    };
  }

  const publicKey = getMercadoPagoPublicKey();
  if (!publicKey) {
    return {
      ok: false as const,
      error: "Falta configurar Mercado Pago para completar el pago.",
      code: "mercadopago_public_key_missing",
    };
  }

  const payload = {
    checkoutMode,
    isTest,
    customer,
    shippingAddress,
    whatsappOptIn: Boolean(input.whatsappOptIn),
    customerNotes: input.customerNotes?.trim() || null,
    requiresInvoice: false,
    items,
  };

  const { data, error } = await supabase.rpc("create_order_transaction_v2", { payload });

  if (error) {
    return {
      ok: false as const,
      error: getCheckoutErrorMessage(error.message),
      code: error.code,
    };
  }

  const result = data as { orderNumber?: string; orderId?: string; lookupToken?: string; total?: number } | null;

  if (!result?.orderNumber || !result.lookupToken) {
    return {
      ok: false as const,
      error: "No pudimos crear tu pedido. Intenta nuevamente.",
      code: "missing_order_reference",
    };
  }

  try {
    await prepareMercadoPagoCheckout(result.orderId ?? "");
  } catch (error) {
    return {
      ok: false as const,
      error: "No pudimos preparar el pago. Intenta nuevamente.",
      code: error instanceof Error ? error.message : "payment_prepare_failed",
    };
  }

  return {
    ok: true as const,
    orderNumber: result.orderNumber,
    orderId: result.orderId ?? "",
    lookupToken: result.lookupToken,
    total: result.total ?? 0,
    paymentProvider: MERCADOPAGO_PROVIDER,
    mercadoPagoPublicKey: publicKey,
  };
}

async function resolveCheckoutItems(
  supabase: ReturnType<typeof createPublicServerClient>,
  items: CartItem[],
) {
  const resolved = [];

  for (const item of items) {
    const quantity = Math.max(1, Number(item.quantity) || 1);

    if (item.type === "bundle") {
      const bundleId = await resolveBundleId(supabase, item);
      resolved.push({
        type: "bundle",
        bundleId,
        quantity,
      });
      continue;
    }

    const productReference = await resolveProductReference(supabase, item);
    resolved.push({
      type: "product",
      productId: productReference.productId,
      variantId: productReference.variantId,
      variantName: item.variantName,
      quantity,
    });
  }

  return resolved;
}

async function resolveProductReference(
  supabase: ReturnType<typeof createPublicServerClient>,
  item: CartItem,
) {
  if (isUuid(item.productId)) {
    return {
      productId: item.productId,
      variantId: isUuid(item.variantId) ? item.variantId : undefined,
    };
  }

  if (item.sku) {
    const { data: variant } = await supabase
      .from("storefront_product_variants")
      .select("id,product_id,sku")
      .eq("sku", item.sku)
      .maybeSingle();

    if (variant?.product_id) {
      return {
        productId: variant.product_id,
        variantId: variant.id,
      };
    }
  }

  const { data: productBySlug } = await supabase
    .from("storefront_products")
    .select("id,sku,slug")
    .eq("slug", item.slug)
    .maybeSingle();
  const product = productBySlug ?? (await supabase
    .from("storefront_products")
    .select("id,sku,slug")
    .eq("sku", item.sku)
    .maybeSingle()).data;

  if (!product?.id) {
    throw new Error("product_unavailable");
  }

  return {
    productId: product.id,
    variantId: undefined,
  };
}

async function resolveBundleId(
  supabase: ReturnType<typeof createPublicServerClient>,
  item: CartItem,
) {
  const candidate = item.bundleId ?? item.productId;
  if (isUuid(candidate)) {
    return candidate;
  }

  const { data: bundle } = await supabase
    .from("storefront_bundles")
    .select("id,slug")
    .eq("slug", item.slug)
    .maybeSingle();

  if (!bundle?.id) {
    throw new Error("bundle_unavailable");
  }

  return bundle.id;
}

function isUuid(value?: string) {
  return Boolean(value?.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i));
}


function sanitizeCustomer(customer: CheckoutCustomerInput) {
  return {
    firstName: customer.firstName.trim(),
    lastName: customer.lastName.trim(),
    phone: customer.phone.trim(),
    email: customer.email.trim().toLowerCase(),
  };
}

function sanitizeAddress(address: CheckoutAddressInput) {
  return {
    street: address.street.trim(),
    exteriorNumber: address.exteriorNumber.trim(),
    interiorNumber: address.interiorNumber?.trim() || "",
    neighborhood: address.neighborhood.trim(),
    postalCode: address.postalCode.trim(),
    city: address.city.trim(),
    state: address.state.trim(),
    references: address.references?.trim() || "",
    deliveryLocation: sanitizeDeliveryLocation(address.deliveryLocation),
  };
}

async function areAllItemsFreeShipping(
  supabase: ReturnType<typeof createPublicServerClient>,
  items: Array<{ productId?: string; type?: string }>,
) {
  const productIds = items.filter((item) => item.type === "product" && item.productId).map((item) => item.productId as string);
  if (productIds.length === 0) return false;

  const { data } = await supabase
    .from("storefront_products")
    .select("id,shipping_mode")
    .in("id", productIds);

  const modes = new Map((data ?? []).map((product) => [product.id ?? "", product.shipping_mode ?? "standard"]));
  return productIds.every((id) => modes.get(id) === "free");
}

function sanitizeDeliveryLocation(location?: DeliveryLocationSnapshot | null): DeliveryLocationSnapshot | undefined {
  if (!location) return undefined;
  const lat = typeof location.lat === "number" ? location.lat : null;
  const lng = typeof location.lng === "number" ? location.lng : null;
  return {
    lat,
    lng,
    googlePlaceId: location.googlePlaceId?.trim() || null,
    googleFormattedAddress: location.googleFormattedAddress?.trim() || null,
    locationConfirmed: Boolean(location.locationConfirmed),
    locationConfirmedAt: location.locationConfirmedAt || null,
  };
}

function getCheckoutErrorMessage(message: string) {
  if (message.includes("checkout_disabled")) {
    return "La compra en linea estara disponible proximamente.";
  }

  if (message.includes("insufficient_stock")) {
    return "Uno de los productos ya no tiene stock suficiente.";
  }

  if (message.includes("product_unavailable") || message.includes("bundle_unavailable")) {
    return "Uno de los productos ya no esta disponible.";
  }

  if (message.includes("product_price_unavailable")) {
    return "Uno de los productos aun no tiene precio disponible para compra.";
  }

  if (message.includes("cart_empty")) {
    return "Tu carrito esta vacio.";
  }

  if (message.includes("delivery_location_unconfirmed")) {
    return "Confirma el punto exacto de entrega.";
  }

  if (message.includes("delivery_lat_invalid") || message.includes("delivery_lng_invalid")) {
    return "No pudimos validar la ubicación de entrega. Intenta nuevamente.";
  }

  if (message.includes("delivery_location_outside_cancun")) {
    return "Este punto está fuera de nuestra zona de entrega local. Revisa la ubicación.";
  }

  return "No pudimos crear tu pedido. Revisa tu carrito e intenta nuevamente.";
}

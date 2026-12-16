import type { Metadata } from "next";
import { CheckoutClient } from "@/components/shop/CheckoutClient";
import { ShopLayout } from "@/components/shop/ShopLayout";
import { getPublicShippingSettings } from "@/lib/shipping-settings";

export const metadata: Metadata = {
  title: "Checkout | Shop NeumoPractice",
  description: "Checkout de Shop NeumoPractice con cálculo de envío por zona.",
};

export default async function CheckoutPage() {
  const shippingSettings = await getPublicShippingSettings();

  return (
    <ShopLayout>
      <CheckoutClient
        googleMapsApiKey={process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY}
        googleMapsMapId={process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID}
        shippingSettings={shippingSettings}
      />
    </ShopLayout>
  );
}

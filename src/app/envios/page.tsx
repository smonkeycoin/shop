import type { Metadata } from "next";
import { ShippingInfoPage } from "@/components/shop/ShippingInfoPage";
import { ShopLayout } from "@/components/shop/ShopLayout";
import { getPublicShippingSettings } from "@/lib/shipping-settings";

export const metadata: Metadata = {
  title: "Envíos | Shop NeumoPractice",
  description:
    "Conoce las opciones de entrega de Shop NeumoPractice: entrega local en Cancún y envíos a todo México con tarifas claras antes de pagar.",
};

export default async function EnviosPage() {
  const shippingSettings = await getPublicShippingSettings();

  return (
    <ShopLayout>
      <ShippingInfoPage shippingSettings={shippingSettings} />
    </ShopLayout>
  );
}

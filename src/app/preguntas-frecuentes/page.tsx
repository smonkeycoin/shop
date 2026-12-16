import type { Metadata } from "next";
import { FaqPageClient } from "@/components/shop/FaqPageClient";
import { ShopLayout } from "@/components/shop/ShopLayout";
import { getPublicShippingSettings } from "@/lib/shipping-settings";

export const metadata: Metadata = {
  title: "Preguntas frecuentes | Shop NeumoPractice",
  description: "Resuelve dudas sobre compras, pagos, envíos, seguimiento y productos en Shop NeumoPractice.",
};

export default async function PreguntasFrecuentesPage() {
  const shippingSettings = await getPublicShippingSettings();

  return (
    <ShopLayout>
      <FaqPageClient shippingSettings={shippingSettings} />
    </ShopLayout>
  );
}

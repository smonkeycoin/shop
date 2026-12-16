import { Breadcrumbs } from "@/components/shop/Breadcrumbs";
import { FavoritesClient } from "@/components/shop/FavoritesClient";
import { ShopLayout } from "@/components/shop/ShopLayout";
import { getStorefrontCatalog } from "@/lib/repositories/catalogRepository";

export const dynamic = "force-dynamic";

export default async function FavoritesPage() {
  const catalog = await getStorefrontCatalog();

  return (
    <ShopLayout>
      <section className="section-shell directory-page">
        <Breadcrumbs items={[{ label: "Favoritos" }]} />
        <header className="catalog-hero directory-hero">
          <div>
            <span className="catalog-eyebrow">FAVORITOS</span>
            <h1>Productos guardados</h1>
            <p>Favoritos locales guardados en este navegador.</p>
          </div>
        </header>
        <FavoritesClient products={catalog.products} />
      </section>
    </ShopLayout>
  );
}

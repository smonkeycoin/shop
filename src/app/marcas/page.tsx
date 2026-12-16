import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { Breadcrumbs } from "@/components/shop/Breadcrumbs";
import { ProductImage } from "@/components/shop/ProductImage";
import { getProductAsset } from "@/data/product-assets";
import { ShopLayout } from "@/components/shop/ShopLayout";
import { getStorefrontCatalog } from "@/lib/repositories/catalogRepository";

export const metadata: Metadata = {
  title: "Marcas seleccionadas | Shop NeumoPractice",
  description: "Marcas y fabricantes respiratorios en catálogo preliminar de Shop NeumoPractice.",
};

export default async function BrandsPage() {
  const catalog = await getStorefrontCatalog();
  const publicBrands = catalog.brands.filter((brand) => brand.featured);

  return (
    <ShopLayout>
      <section className="section-shell directory-page">
        <Breadcrumbs items={[{ label: "Marcas" }]} />
        <header className="catalog-hero directory-hero">
          <div>
            <span className="catalog-eyebrow">MARCAS</span>
            <h1>Marcas seleccionadas</h1>
            <p>Productos de fabricantes especializados en cuidado respiratorio.</p>
          </div>
        </header>
        <div className="brand-directory-grid">
          {publicBrands.map((brand) => {
            const products = catalog.products.filter((product) => product.brandSlug === brand.slug);
            const photos = products
              .map((product) => getProductAsset(product.id)?.localPath ?? product.images[0])
              .filter(Boolean)
              .slice(0, 3);

            return (
              <Link className="brand-directory-card" href={`/marcas/${brand.slug}`} key={brand.slug}>
                <span className="brand-directory-wordmark">{brand.name}</span>
                <p>{brand.description}</p>
                <small>{products.length} productos</small>
                <span className="directory-action">
                  Ver productos <ArrowRight size={15} aria-hidden="true" />
                </span>
                {photos.length > 0 && (
                  <span className="brand-samples" aria-hidden="true">
                    {photos.map((src, index) => (
                      <span key={index}><ProductImage src={src} alt="" sizes="(max-width: 680px) 28vw, 210px" /></span>
                    ))}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </section>
    </ShopLayout>
  );
}

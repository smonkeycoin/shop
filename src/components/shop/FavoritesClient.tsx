"use client";

import Link from "next/link";
import { Heart } from "lucide-react";
import { ProductCard } from "@/components/shop/ProductCard";
import { useShop } from "@/components/shop/ShopProvider";
import type { Product } from "@/types/commerce";

type FavoritesClientProps = {
  products: Product[];
};

export function FavoritesClient({ products }: FavoritesClientProps) {
  const { favoriteIds } = useShop();
  const favoriteProducts = products.filter((product) => favoriteIds.includes(product.id));

  if (favoriteProducts.length > 0) {
    return (
      <div className="catalog-products-grid favorites-grid">
        {favoriteProducts.map((product) => (
          <ProductCard product={product} key={product.id} />
        ))}
      </div>
    );
  }

  return (
    <div className="empty-state">
      <Heart size={38} aria-hidden="true" />
      <h2>Aún no tienes favoritos.</h2>
      <p>Guarda productos visibles desde el catálogo para encontrarlos rápido después.</p>
      <Link className="button-primary" href="/productos">
        Ver productos
      </Link>
    </div>
  );
}

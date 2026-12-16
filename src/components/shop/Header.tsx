"use client";

import type { FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  Heart,
  Menu,
  PackageSearch,
  Search,
  ShieldCheck,
  ShoppingCart,
  Stethoscope,
  Truck,
  User,
  X,
} from "lucide-react";
import { formatPrice } from "@/data/catalog";
import { getProductAsset } from "@/data/product-assets";
import type { Product } from "@/types/commerce";
import { CartDrawer } from "./CartDrawer";
import { Logo } from "./Logo";
import { useShop } from "./ShopProvider";
import { ShopToast } from "./ShopToast";

const navItems = [
  { label: "Inicio", href: "/" },
  { label: "Productos", href: "/productos" },
  { label: "Kits", href: "/kits" },
  { label: "Marcas", href: "/marcas" },
  { label: "Categorías", href: "/categorias" },
  { label: "Seguir pedido", href: "/seguimiento" },
  { label: "Profesionales de la salud", href: "/profesionales" },
  { label: "Nosotros", href: "/nosotros" },
  { label: "Contacto", href: "/contacto" },
];

// TODO: Replace public login destination when customer accounts are implemented.
const publicLoginHref = "/admin/login";

type HeaderProps = {
  products?: Product[];
};

export function Header({ products }: HeaderProps) {
  const header = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [dropdown, setDropdown] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const { cartCount, catalogProducts, navigationCategories, favoriteIds, openCart } = useShop();
  const pathname = usePathname();
  const router = useRouter();
  const searchableProducts = products ?? catalogProducts;

  const navigation = useMemo<Record<string, { label: string; href: string }[]>>(() => ({
    "/productos": catalogProducts.slice(0, 8).map(({ name, slug }) => ({ label: name, href: `/productos/${slug}` })),
    "/categorias": navigationCategories.map(({ name, slug }) => ({
      label: name,
      href: `/productos?categoria=${encodeURIComponent(slug)}#product-results`,
    })),
  }), [catalogProducts, navigationCategories]);

  const searchResults = useMemo(() => {
    if (query.trim().length < 2) {
      return [];
    }

    const cleanQuery = query.trim().toLowerCase();

    return searchableProducts
      .filter((product) =>
        [
          product.name,
          product.shortName,
          product.shortDescription,
          product.brand,
          product.sku,
          ...product.variants.flatMap((variant) => [variant.sku, variant.name]),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(cleanQuery),
      )
      .slice(0, 5);
  }, [query, searchableProducts]);

  function closeMenus() {
    setMenuOpen(false);
    setDropdown(null);
  }

  useEffect(() => {
    if (!menuOpen && !dropdown) return;

    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !header.current?.contains(event.target)) closeMenus();
    }

    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [menuOpen, dropdown]);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanQuery = query.trim();

    if (cleanQuery) {
      router.push(`/productos?q=${encodeURIComponent(cleanQuery)}`);
      setSearchFocused(false);
      closeMenus();
    }
  }

  function isActive(href: string) {
    if (href === "/") {
      return pathname === "/";
    }

    return pathname.startsWith(href);
  }

  return (
    <>
      <div className="utility-bar">
        <div className="section-shell utility-inner">
          <span className="utility-item">
            <Truck size={16} aria-hidden="true" />
            Envíos a todo México
          </span>
          <span className="utility-item">
            <ShieldCheck size={16} aria-hidden="true" />
            Productos seleccionados
          </span>
          <span className="utility-item">
            <Stethoscope size={16} aria-hidden="true" />
            Atención personalizada
          </span>
        </div>
      </div>

      <header
        className="site-header"
        ref={header}
        onBlur={(event) => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) closeMenus();
        }}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          if (dropdown) {
            header.current?.querySelector<HTMLButtonElement>('.nav-toggle[aria-expanded="true"]')?.focus();
            setDropdown(null);
          } else if (menuOpen) {
            closeMenus();
            menuButton.current?.focus();
          }
        }}
      >
        <div className="section-shell header-main">
          <Logo />
          <form
            className="search-form"
            role="search"
            onSubmit={handleSearch}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setSearchFocused(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape" && searchFocused) {
                event.preventDefault();
                event.currentTarget.querySelector("input")?.focus();
                setSearchFocused(false);
              }
            }}
          >
            <label className="sr-only" htmlFor="site-search">
              Buscar productos
            </label>
            <input
              id="site-search"
              type="search"
              placeholder="Buscar productos..."
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setSearchFocused(true);
              }}
              onFocus={() => {
                closeMenus();
                setSearchFocused(true);
              }}
            />
            <button className="search-button" type="submit" aria-label="Buscar">
              <Search size={18} aria-hidden="true" />
            </button>
            {searchFocused && query.trim().length >= 2 ? (
              <div className="search-popover">
                {searchResults.length > 0 ? (
                  searchResults.map((product) => {
                    const image = getProductAsset(product.id)?.localPath ?? product.images[0];

                    return (
                      <Link
                        className="search-result"
                        href={`/productos/${product.slug}`}
                        key={product.id}
                        onClick={() => setSearchFocused(false)}
                      >
                        <span className="search-result-image">
                          {image ? <Image src={image} alt="" fill sizes="44px" /> : <PackageSearch size={18} aria-hidden="true" />}
                        </span>
                        <span>
                          <strong>{product.shortName ?? product.name}</strong>
                          <small>
                            {product.brand} · {product.sku} · {product.retailPrice > 0 ? formatPrice(product.retailPrice) : "Precio por confirmar"}
                          </small>
                        </span>
                      </Link>
                    );
                  })
                ) : (
                  <p className="search-no-results">No encontramos coincidencias rápidas.</p>
                )}
                <button className="search-all" type="submit">
                  Ver todos los resultados para “{query.trim()}”
                </button>
              </div>
            ) : null}
          </form>

          <div className="header-actions">
            <Link className="header-action login-action" href={publicLoginHref} aria-label="Iniciar sesión">
              <User size={20} aria-hidden="true" />
              <span>Iniciar sesión</span>
            </Link>
            <Link className="header-action favorite-header-action" href="/favoritos" aria-label="Favoritos">
              <Heart size={20} aria-hidden="true" />
              <span>Favoritos</span>
              {favoriteIds.length > 0 ? <span className="mini-count">{favoriteIds.length}</span> : null}
            </Link>
            <button
              className="header-action cart-button"
              type="button"
              aria-label={`Carrito con ${cartCount} productos`}
              onClick={() => {
                closeMenus();
                openCart();
              }}
            >
              <ShoppingCart size={20} aria-hidden="true" />
              <span className="cart-badge">{cartCount}</span>
              <span>Carrito</span>
            </button>
            <button
              className="mobile-menu-button"
              type="button"
              aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
              aria-expanded={menuOpen}
              aria-controls="shop-navigation"
              ref={menuButton}
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                setDropdown(null);
                setMenuOpen((current) => !current);
              }}
            >
              {menuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
            </button>
          </div>
        </div>

        <div className={`nav-wrap ${menuOpen ? "open" : ""}`}>
          <nav className="section-shell primary-nav" id="shop-navigation" aria-label="Navegación principal">
            {navItems.map((item) => {
              const links = navigation[item.href];
              const expanded = dropdown === item.href;
              const id = `nav-${item.href.slice(1)}`;
              const link = (
                <Link
                  key={item.href}
                  className={isActive(item.href) ? "active" : undefined}
                  aria-current={pathname === item.href ? "page" : undefined}
                  href={item.href}
                  onClick={closeMenus}
                >
                  {item.label}
                </Link>
              );

              if (!links?.length) return link;
              return (
                <div
                  className="nav-group"
                  key={item.href}
                  onBlur={(event) => {
                    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setDropdown(null);
                  }}
                >
                  {link}
                  <button
                    type="button"
                    className="nav-toggle"
                    aria-label={`Opciones de ${item.label}`}
                    aria-expanded={expanded}
                    aria-controls={id}
                    onClick={(event) => {
                      event.currentTarget.focus({ preventScroll: true });
                      setDropdown(expanded ? null : item.href);
                    }}
                  >
                    <ChevronDown size={17} aria-hidden="true" />
                  </button>
                  <div className="nav-options" id={id} hidden={!expanded}>
                    {links.map(({ label, href }) => (
                      <Link href={href} key={href} onClick={closeMenus}>{label}</Link>
                    ))}
                  </div>
                </div>
              );
            })}
          </nav>
        </div>
      </header>
      <CartDrawer />
      <ShopToast />
    </>
  );
}

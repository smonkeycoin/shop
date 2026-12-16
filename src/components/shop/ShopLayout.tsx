import type { ReactNode } from "react";
import { Footer } from "./Footer";
import { Header } from "./Header";

type ShopLayoutProps = {
  children: ReactNode;
  home?: boolean;
};

export function ShopLayout({ children, home }: ShopLayoutProps) {
  return (
    <main className={`shop-page glass-shop ${home ? "glass-home" : "glass-inner"}`}>
      <Header />
      {children}
      <Footer />
    </main>
  );
}

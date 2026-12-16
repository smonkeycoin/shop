import type { ReactNode } from "react";
import { Footer } from "./Footer";
import { Header, type HomeNavigation } from "./Header";

type ShopLayoutProps = {
  children: ReactNode;
  homeNavigation?: HomeNavigation;
};

export function ShopLayout({ children, homeNavigation }: ShopLayoutProps) {
  return (
    <main className={homeNavigation ? "shop-page glass-home" : "shop-page"}>
      <Header homeNavigation={homeNavigation} />
      {children}
      <Footer />
    </main>
  );
}

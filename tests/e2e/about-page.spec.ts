import { expect, test } from "@playwright/test";

test.describe("about page", () => {
  test("renders the redesigned Nosotros page on desktop", async ({ page }) => {
    await page.goto("/nosotros");

    await expect(page).toHaveTitle("Nosotros | Shop NeumoPractice");
    await expect(page.getByRole("heading", { name: "Productos respiratorios seleccionados para la vida real." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Menos vueltas. Más claridad." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "No queremos vender de todo." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Una tienda conectada con la práctica respiratoria." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Desde Cancún, para todo México." })).toBeVisible();
    await expect(page.getByText("Pago procesado con Mercado Pago.")).toBeVisible();

    await expect(page.getByRole("link", { name: "Ver productos" }).first()).toHaveAttribute("href", "/productos");
    await expect(page.getByRole("link", { name: "Contactarnos" }).first()).toHaveAttribute("href", "/contacto");
    await expect(page.getByRole("link", { name: "Conocer NeumoPractice" })).toHaveAttribute("href", "https://neumopractice.com");
    await expect(page.getByRole("link", { name: "Conocer NeumoPractice" })).toHaveAttribute("target", "_blank");
  });

  test("keeps the Nosotros layout inside the mobile viewport", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 1200 });
    await page.goto("/nosotros");

    await expect(page.getByRole("heading", { name: "Productos respiratorios seleccionados para la vida real." })).toBeVisible();
    await expect(page.getByRole("link", { name: "Ver productos" }).first()).toBeVisible();

    const viewport = await page.evaluate(() => ({
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
    }));

    expect(viewport.scrollWidth).toBeLessThanOrEqual(viewport.clientWidth);
  });
});

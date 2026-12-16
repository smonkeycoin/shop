import { expect, test, type Page } from "@playwright/test";

const blockedCopy = /placeholder|en preparación|próximamente|Lorem|Stripe|\bdemo\b|\btest\b|QA product|envío gratis universal/i;
const internalShippingCopy = /\bstandard\b|\bbulky\b|shipping_mode/i;
const viewports = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
] as const;

test.describe("customer confidence pages", () => {
  for (const viewport of viewports) {
    test(`renders Envíos on ${viewport.name} with live rates, links, and no stale copy`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto("/envios");

      await expect(page).toHaveTitle("Envíos | Shop NeumoPractice");
      await expect(page.getByRole("heading", { name: "Tu pedido, claro desde antes de pagar." })).toBeVisible();
      await expect(page.getByText("$149.00 por pedido")).toBeVisible();
      await expect(page.getByText("$189.00 por pedido")).toBeVisible();
      await expect(page.getByRole("heading", { name: "Una tarifa por pedido." })).toBeVisible();
      await expect(page.getByRole("heading", { name: "¿Y si un producto tiene envío gratis?" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "En Cancún, dinos exactamente dónde." })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Después de comprar" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Tiempos de entrega" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Seguimiento sin complicaciones." })).toBeVisible();
      await expect(page.getByRole("link", { name: "Preguntas frecuentes" }).first()).toHaveAttribute("href", "/faq");
      await expect(page.getByRole("link", { name: "Ver productos" }).first()).toHaveAttribute("href", "/productos");

      const bodyText = await page.locator("body").innerText();
      expect(bodyText).not.toMatch(blockedCopy);
      expect(bodyText).not.toMatch(internalShippingCopy);
      await expectNoHorizontalOverflow(page);
    });

    test(`renders FAQ categories and accessible accordion answers on ${viewport.name}`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto("/faq");

      await expect(page).toHaveTitle("Preguntas frecuentes | Shop NeumoPractice");
      await expect(page.getByRole("heading", { name: "Lo importante, sin letra pequeña." })).toBeVisible();

      const categoryNav = page.getByRole("navigation", { name: "Categorías de preguntas frecuentes" });
      const faqRegion = page.getByLabel("Preguntas frecuentes", { exact: true });
      for (const category of ["Compra", "Pagos", "Envíos", "Pedidos", "Productos", "Ayuda"]) {
        await expect(categoryNav.getByRole("link", { name: category, exact: true })).toBeVisible();
        await expect(faqRegion.getByRole("heading", { name: category, exact: true })).toBeVisible();
      }

      const shippingQuestion = page.getByRole("button", { name: /¿Cuánto cuesta el envío en Cancún?/ });
      await expect(shippingQuestion).toHaveAttribute("aria-expanded", "false");
      await shippingQuestion.click();
      await expect(shippingQuestion).toHaveAttribute("aria-expanded", "true");
      await expect(page.getByText("La entrega local en Cancún cuesta $149.00 por pedido.")).toBeVisible();
      await page.getByRole("button", { name: /¿Cuánto cuesta el envío al resto de México?/ }).click();
      await expect(page.getByText("El envío nacional cuesta $189.00 por pedido.")).toBeVisible();
      await expect(page.getByRole("link", { name: "Ver opciones de envío" }).first()).toHaveAttribute("href", "/envios");

      await page.getByRole("button", { name: "¿Pueden recomendarme qué producto necesito?" }).click();
      await expect(page.getByText("consulta a tu profesional de salud")).toBeVisible();

      const bodyText = await page.locator("body").innerText();
      expect(bodyText).not.toMatch(blockedCopy);
      expect(bodyText).not.toMatch(internalShippingCopy);
      await expectNoHorizontalOverflow(page);
    });
  }
});

async function expectNoHorizontalOverflow(page: Page) {
  const viewport = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));

  expect(viewport.scrollWidth).toBeLessThanOrEqual(viewport.clientWidth);
}

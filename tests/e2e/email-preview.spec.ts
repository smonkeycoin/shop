import { expect, test } from "@playwright/test";

test.describe("transactional email previews", () => {
  test("order confirmation preview renders desktop and mobile-safe content", async ({ page }) => {
    await page.goto("/dev/email-preview/order-confirmation");
    await expect(page.getByRole("heading", { name: "Order Confirmation Preview" })).toBeVisible();
    const frame = page.frameLocator('iframe[title="Order Confirmation Preview"]');
    await expect(frame.getByText("Pedido confirmado")).toBeVisible();
    await expect(frame.getByText("Gracias por tu compra, Trino")).toBeVisible();
    await expect(frame.getByText("#NP-100044")).toBeVisible();
    await expect(frame.getByText("Gratis")).toBeVisible();

    await page.setViewportSize({ width: 390, height: 900 });
    await expect(frame.getByText("NeumoPractice Shop")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(overflow).toBe(false);
  });

  test("shipping confirmation preview renders tracking CTA", async ({ page }) => {
    await page.goto("/dev/email-preview/shipping-confirmation");
    await expect(page.getByRole("heading", { name: "Shipping Confirmation Preview" })).toBeVisible();
    const frame = page.frameLocator('iframe[title="Shipping Confirmation Preview"]');
    await expect(frame.getByText("Tu pedido ya va en camino").first()).toBeVisible();
    await expect(frame.getByText("DHL Express")).toBeVisible();
    await expect(frame.getByText("Rastrear mi pedido")).toBeVisible();
    await expect(frame.getByText("$149.00").first()).toBeVisible();
  });

  test("admin order alert preview renders operations CTA", async ({ page }) => {
    await page.goto("/dev/email-preview/admin-order-alert");
    await expect(page.getByRole("heading", { name: "Admin Order Alert Preview" })).toBeVisible();
    const frame = page.frameLocator('iframe[title="Admin Order Alert Preview"]');
    await expect(frame.getByText("NUEVO PEDIDO PAGADO")).toBeVisible();
    await expect(frame.getByText("Hay un nuevo pedido por preparar.")).toBeVisible();
    await expect(frame.getByText("Abrir ubicacion en Google Maps")).toBeVisible();
    await expect(frame.getByText("Ver pedido")).toBeVisible();
  });
});

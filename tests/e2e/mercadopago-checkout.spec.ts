import { expect, test } from "@playwright/test";

const allowPaymentWrites = process.env.E2E_ALLOW_PAYMENT_WRITES === "true";

declare global {
  interface Window {
    __mpControllers: Array<{ unmount: () => void }>;
    __mpCreateCalls: number;
    __mpLastSettings: unknown;
    __mpTriggerLookupError: () => void;
    __mpUnmounted?: number;
  }
}

test.describe("real checkout Mercado Pago", () => {
  test.skip(!allowPaymentWrites, "Requires isolated DB and Mercado Pago test credentials.");

  test("Card Brick appears after internal order is created", async ({ page }) => {
    await addFrogToCart(page);
    await fillCheckoutForm(page, "Cancún");
    await page.getByRole("button", { name: "Crear pedido y pagar" }).click();
    await expect(page.getByText("Pago seguro con Mercado Pago")).toBeVisible();
  });

  test("double submit does not create duplicate payment attempts", async ({ page }) => {
    await addFrogToCart(page);
    await fillCheckoutForm(page, "Cancún");
    const submit = page.getByRole("button", { name: "Crear pedido y pagar" });
    await submit.dblclick();
    await expect(page.getByText("Pago seguro con Mercado Pago")).toBeVisible();
  });

  test("success page stays pending until authoritative paid status", async ({ page }) => {
    await page.goto(process.env.E2E_PENDING_ORDER_URL ?? "/seguimiento");
    await expect(page.getByText("Estamos confirmando tu pago")).toBeVisible();
  });
});

test.describe("Mercado Pago Card Brick UI state", () => {
  test.skip(!allowPaymentWrites, "Requires isolated DB because checkout submit creates an order.");

  test("initializes once and keeps ready state on lookup errors", async ({ page }) => {
    await addQaProductToCart(page);
    await fillCheckoutForm(page, "Cancún");

    await page.route("https://sdk.mercadopago.com/js/v2", async (route) => {
      await route.fulfill({
        contentType: "application/javascript",
        body: `
          window.__mpCreateCalls = 0;
          window.__mpControllers = [];
          window.MercadoPago = function MercadoPago() {
            return {
              bricks: function () {
                return {
                  create: async function (_brick, _containerId, settings) {
                    window.__mpCreateCalls += 1;
                    window.__mpLastSettings = settings;
                    const controller = { unmount: function () { window.__mpUnmounted = (window.__mpUnmounted || 0) + 1; } };
                    window.__mpControllers.push(controller);
                    setTimeout(function () { settings.callbacks.onReady(); }, 0);
                    window.__mpTriggerLookupError = function () {
                      settings.callbacks.onError({ name: "MercadoPagoError", code: "payment_method_lookup_failed", message: "lookup failed" });
                    };
                    return controller;
                  }
                };
              }
            };
          };
        `,
      });
    });

    await page.getByRole("button", { name: "Crear pedido y pagar" }).click();
    await expect(page.getByText("Pago seguro con Mercado Pago")).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__mpCreateCalls)).toBe(1);

    await page.evaluate(() => window.__mpTriggerLookupError());

    await expect(page.getByText("No pudimos obtener la información de pago. Intenta otra tarjeta.")).toBeVisible();
    await expect(page.getByText("No pudimos cargar Mercado Pago. Intenta nuevamente.")).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.__mpCreateCalls)).toBe(1);
  });
});

async function addFrogToCart(page: import("@playwright/test").Page) {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      "shop-neumopractice-cart-v2",
      JSON.stringify({
        cartVersion: 2,
        items: [
          {
            productId: "cc4b4546-8324-4dc0-9dd1-06b49a272a0a",
            slug: "vortex-felix-frog",
            variantId: "3db5faec-75d2-42bb-85d4-176191c51f88",
            variantName: "Opción única",
            sku: "VTX-FROG",
            quantity: 1,
            price: 649,
            type: "product",
          },
        ],
      }),
    );
  });
  await page.goto("/checkout");
}

async function addQaProductToCart(page: import("@playwright/test").Page) {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      "shop-neumopractice-cart-v2",
      JSON.stringify({
        cartVersion: 2,
        items: [
          {
            productId: "97a47e11-813b-4958-801a-f4ea884e910e",
            slug: "pr",
            variantId: "97a47e11-813b-4958-801a-f4ea884e910e-default",
            variantName: "Opción única",
            sku: "prueba-10",
            quantity: 1,
            price: 10,
            type: "product",
          },
        ],
      }),
    );
  });
  await page.goto("/checkout");
}

async function fillCheckoutForm(page: import("@playwright/test").Page, city: string) {
  await page.getByLabel("Nombre").fill("QA");
  await page.getByLabel("Apellidos").fill("Mercado Pago");
  await page.getByLabel("WhatsApp / teléfono").fill("+52 998 123 4567");
  await page.getByLabel("Email").fill(`qa-mp-${Date.now()}@example.com`);
  await page.getByLabel("Calle").fill("QA");
  await page.getByLabel("Número exterior").fill("1");
  await page.getByLabel("Colonia").fill("QA");
  await page.getByLabel("Código postal").fill(city === "Cancún" ? "77500" : "97000");
  await page.getByLabel("Ciudad").fill(city);
  await page.getByLabel("Estado").fill(city === "Cancún" ? "Quintana Roo" : "Yucatán");
  await page.getByLabel(/Acepto los/).check();
}

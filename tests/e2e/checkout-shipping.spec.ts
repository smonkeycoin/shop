import { expect, test } from "@playwright/test";

test.describe("checkout regional shipping", () => {
  test("invoice block is absent and terms stay as one legal line", async ({ page }) => {
    await addFrogToCart(page);

    await expect(page.getByText("Necesito factura")).toHaveCount(0);
    await expect(page.getByText("La información fiscal se solicitará después de confirmar tu pedido.")).toHaveCount(0);

    const terms = page.locator(".terms-check");
    await expect(terms).toBeVisible();
    await expect(terms.getByRole("checkbox")).toBeVisible();
    await expect(terms.getByRole("link", { name: "términos" })).toBeVisible();
    await expect(terms.getByRole("link", { name: "aviso de privacidad" })).toBeVisible();
  });

  test("empty city keeps shipping pending", async ({ page }) => {
    await addFrogToCart(page);

    await expect(page.getByText("Agrega tu ciudad para calcular el envío.")).toBeVisible();
    await expect(page.getByText("Por calcular").first()).toBeVisible();
    await expect(page.getByText("ENVÍO NACIONAL", { exact: true })).toHaveCount(0);
  });

  test("Cancún shows local shipping at 149", async ({ page }) => {
    await addFrogToCart(page);

    await fillShippingLocation(page, { city: "Cancún", state: "Quintana Roo", postalCode: "77500" });

    await expect(page.getByText("ENVÍO LOCAL CANCÚN", { exact: true })).toBeVisible();
    await expect(page.getByText("$149.00 por pedido")).toBeVisible();
    await expect(page.getByText("Entrega local en Cancún.")).toBeVisible();
    await expect(page.getByText("$798.00 MXN")).toBeVisible();
  });

  test("national cities show DHL shipping at 189", async ({ page }) => {
    await addFrogToCart(page);

    await fillShippingLocation(page, { city: "Mérida", state: "Yucatán", postalCode: "97000" });

    await expect(page.getByText("ENVÍO NACIONAL", { exact: true })).toBeVisible();
    await expect(page.getByText("$189.00 por pedido")).toBeVisible();
    await expect(page.getByText("Entrega estimada: 2–5 días hábiles según destino.")).toBeVisible();
    await expect(page.getByText("$838.00 MXN")).toBeVisible();
  });

  test("city changes recalculate shipping immediately", async ({ page }) => {
    await addFrogToCart(page);

    await fillShippingLocation(page, { city: "Cancun", state: "Quintana Roo", postalCode: "77500" });
    await expect(page.getByText("ENVÍO LOCAL CANCÚN", { exact: true })).toBeVisible();
    await expect(page.getByText("$798.00 MXN")).toBeVisible();

    await page.getByLabel("Ciudad").fill("CDMX");
    await page.getByLabel("Estado").fill("Ciudad de México");
    await page.getByLabel("Código postal").fill("06000");

    await expect(page.getByText("ENVÍO NACIONAL", { exact: true })).toBeVisible();
    await expect(page.getByText("$838.00 MXN")).toBeVisible();

    await page.getByLabel("Ciudad").fill("Cancún");
    await expect(page.getByText("ENVÍO LOCAL CANCÚN", { exact: true })).toBeVisible();
    await expect(page.getByText("$798.00 MXN")).toBeVisible();
  });

  test("multi-item cart still charges one shipping fee", async ({ page }) => {
    await addFrogToCart(page, 2);
    await fillShippingLocation(page, { city: "Cancún", state: "Quintana Roo", postalCode: "77500" });

    await expect(page.getByText("$149.00 por pedido")).toBeVisible();
    await expect(page.getByText("$1,447.00 MXN")).toBeVisible();

    await page.getByLabel("Ciudad").fill("Mérida");
    await expect(page.getByText("$189.00 por pedido")).toBeVisible();
    await expect(page.getByText("$1,487.00 MXN")).toBeVisible();
  });

  test("free-shipping QA product totals 10 without destination shipping", async ({ page }) => {
    if (!await addQaProductToCart(page)) {
      test.skip(true, "QA free-shipping product is not available in the current storefront catalog.");
      return;
    }
    if (!await hasQaFreeShippingFixture(page)) {
      test.skip(true, "QA free-shipping product is not available in the current storefront catalog.");
      return;
    }

    await expect(page.getByText("ENVÍO GRATIS", { exact: true })).toBeVisible();
    await expect(page.getByText("Sin costo de envío")).toBeVisible();
    await expect(page.getByRole("complementary").getByText("$10.00 MXN")).toBeVisible();

    await fillShippingLocation(page, { city: "Cancún", state: "Quintana Roo", postalCode: "77500" });
    await expect(page.getByText("ENVÍO GRATIS", { exact: true })).toBeVisible();
    await expect(page.getByRole("complementary").getByText("$10.00 MXN")).toBeVisible();

    await page.getByLabel("Ciudad").fill("Mérida");
    await page.getByLabel("Estado").fill("Yucatán");
    await expect(page.getByText("ENVÍO GRATIS", { exact: true })).toBeVisible();
    await expect(page.getByRole("complementary").getByText("$10.00 MXN")).toBeVisible();
  });

  test("mixed free and standard cart uses one regional shipping fee", async ({ page }) => {
    if (!await addMixedQaAndFrogCart(page)) {
      test.skip(true, "QA free-shipping product is not available in the current storefront catalog.");
      return;
    }
    if (!await hasQaFreeShippingFixture(page)) {
      test.skip(true, "QA free-shipping product is not available in the current storefront catalog.");
      return;
    }

    await fillShippingLocation(page, { city: "Cancún", state: "Quintana Roo", postalCode: "77500" });
    await expect(page.getByText("ENVÍO LOCAL CANCÚN", { exact: true })).toBeVisible();
    await expect(page.getByText("$149.00 por pedido")).toBeVisible();
    await expect(page.getByText("$808.00 MXN")).toBeVisible();

    await page.getByLabel("Ciudad").fill("Mérida");
    await page.getByLabel("Estado").fill("Yucatán");
    await expect(page.getByText("ENVÍO NACIONAL", { exact: true })).toBeVisible();
    await expect(page.getByText("$189.00 por pedido")).toBeVisible();
    await expect(page.getByText("$848.00 MXN")).toBeVisible();
  });
});

test.describe("checkout server-side shipping revalidation", () => {
  test.skip(process.env.E2E_ALLOW_CHECKOUT_WRITES !== "true", "Requires isolated DB because checkout submit creates an order.");

  test("server recalculates shipping on submit", async ({ page }) => {
    await addFrogToCart(page);
    await page.getByLabel("Nombre").fill("QA");
    await page.getByLabel("Apellidos").fill("Shipping");
    await page.getByLabel("WhatsApp / teléfono").fill("+52 998 123 4567");
    await page.getByLabel("Email").fill(`qa-shipping-${Date.now()}@example.com`);
    await page.getByLabel("Calle").fill("QA");
    await page.getByLabel("Número exterior").fill("1");
    await page.getByLabel("Colonia").fill("QA");
    await fillShippingLocation(page, { city: "Cancún", state: "Quintana Roo", postalCode: "77500" });
    await page.getByLabel(/Acepto los/).check();

    await page.getByRole("button", { name: "Crear pedido y pagar" }).click();

    await expect(page.getByText("Pedido confirmado")).toBeVisible();
    await expect(page.getByText("$798.00 MXN")).toBeVisible();
  });
});

async function addFrogToCart(page: import("@playwright/test").Page, times = 1) {
  await page.addInitScript((quantity) => {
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
            quantity,
            price: 649,
            type: "product",
          },
        ],
      }),
    );
  }, times);
  await page.goto("/checkout");
  await expect(page.getByRole("heading", { name: "Finaliza tu pedido" })).toBeVisible();
}

async function hasQaFreeShippingFixture(page: import("@playwright/test").Page) {
  return await page.getByRole("complementary").getByText("$10.00").count() > 0;
}

async function addQaProductToCart(page: import("@playwright/test").Page) {
  return setCartAllowingMissingFixture(page, [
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
  ]);
}

async function addMixedQaAndFrogCart(page: import("@playwright/test").Page) {
  return setCartAllowingMissingFixture(page, [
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
  ]);
}

async function setCartAllowingMissingFixture(page: import("@playwright/test").Page, items: Array<Record<string, unknown>>) {
  await page.addInitScript((cartItems) => {
    window.localStorage.setItem(
      "shop-neumopractice-cart-v2",
      JSON.stringify({
        cartVersion: 2,
        items: cartItems,
      }),
    );
  }, items);
  await page.goto("/checkout");
  return await page.getByRole("heading", { name: "Finaliza tu pedido" }).count() > 0;
}

async function fillShippingLocation(
  page: import("@playwright/test").Page,
  location: { city: string; state: string; postalCode: string },
) {
  await page.getByLabel("Código postal").fill(location.postalCode);
  await page.getByLabel("Ciudad").fill(location.city);
  await page.getByLabel("Estado").fill(location.state);
}

import { expect, test } from "@playwright/test";

const allowWrites = process.env.E2E_ALLOW_ADMIN_WRITES === "true";
const productId = process.env.ADMIN_PRODUCT_ID;
const storageState = process.env.ADMIN_STORAGE_STATE;

test.describe("admin product media UX", () => {
  test.skip(!allowWrites || !productId || !storageState, "Requires isolated admin DB plus ADMIN_STORAGE_STATE and ADMIN_PRODUCT_ID.");

  test.use({ storageState });

  test("save shows confirmation", async ({ page }) => {
    await page.goto(`/admin/products/${productId}`);
    await page.getByLabel("Descripcion corta").fill(`QA save ${Date.now()}`);
    await expect(page.getByText("Cambios sin guardar")).toBeVisible();
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(page.getByText("Producto guardado correctamente.")).toBeVisible();
    await expect(page.getByText("Cambios sin guardar")).toHaveCount(0);
  });

  test("save and show updates visibility", async ({ page }) => {
    await page.goto(`/admin/products/${productId}`);
    const visible = page.getByLabel("Mostrar en tienda");
    if (!(await visible.isChecked())) {
      await visible.check();
    }
    await page.getByRole("button", { name: "Guardar y mostrar" }).click();
    await expect(page.getByText("Producto guardado y visible en tienda.")).toBeVisible();
    await expect(visible).toBeChecked();
  });

  test("upload image appears immediately and duplicate double click is blocked", async ({ page }) => {
    await page.goto(`/admin/products/${productId}`);
    const initialCount = await page.locator(".admin-image-item").count();
    const fileName = `qa-media-${Date.now()}.png`;
    const filePayload = {
      name: fileName,
      mimeType: "image/png",
      buffer: tinyPng(),
    };

    await page.locator('input[type="file"][name="image"]').setInputFiles(filePayload);
    const submit = page.getByRole("button", { name: "Subir imagen" });
    await submit.dblclick();
    await expect(page.getByText("Subiendo imagen...")).toBeVisible();
    await expect(page.getByText("Imagen subida correctamente.")).toBeVisible();
    await expect(page.locator(".admin-image-item")).toHaveCount(initialCount + 1);

    await page.locator('input[type="file"][name="image"]').setInputFiles(filePayload);
    await page.getByRole("button", { name: "Subir imagen" }).click();
    await expect(page.getByText("Esa imagen ya esta en la galeria.")).toBeVisible();
    await expect(page.locator(".admin-image-item")).toHaveCount(initialCount + 1);
  });

  test("second upload does not reveal stale first asset", async ({ page }) => {
    await page.goto(`/admin/products/${productId}`);
    const initialCount = await page.locator(".admin-image-item").count();

    await uploadNamedImage(page, `qa-first-${Date.now()}.png`);
    await expect(page.locator(".admin-image-item")).toHaveCount(initialCount + 1);

    await uploadNamedImage(page, `qa-second-${Date.now()}.png`);
    await expect(page.locator(".admin-image-item")).toHaveCount(initialCount + 2);
  });

  test("primary image switch updates UI", async ({ page }) => {
    await page.goto(`/admin/products/${productId}`);
    if ((await page.locator(".admin-image-item").count()) < 2) {
      await uploadNamedImage(page, `qa-primary-a-${Date.now()}.png`);
      await uploadNamedImage(page, `qa-primary-b-${Date.now()}.png`);
    }

    const secondCard = page.locator(".admin-image-item").nth(1);
    await secondCard.getByRole("button", { name: "Usar como principal" }).click();
    await expect(page.getByText("Imagen principal actualizada.")).toBeVisible();
    await expect(secondCard.getByText("Principal")).toBeVisible();
  });
});

async function uploadNamedImage(page: import("@playwright/test").Page, name: string) {
  await page.locator('input[type="file"][name="image"]').setInputFiles({
    name,
    mimeType: "image/png",
    buffer: tinyPng(),
  });
  await page.getByRole("button", { name: "Subir imagen" }).click();
  await expect(page.getByText("Imagen subida correctamente.")).toBeVisible();
}

function tinyPng() {
  return Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=",
    "base64",
  );
}

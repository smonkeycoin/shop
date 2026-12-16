import { AdminPageHeader } from "@/components/admin/AdminUi";
import { saveSettingsAction } from "@/lib/admin/actions";
import { getSettings } from "@/lib/admin/backoffice";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const settings = await getSettings();
  const value = (key: string, fallback = "") => {
    const setting = settings.find((item) => item.key === key);
    if (setting?.value == null) return fallback;
    return typeof setting.value === "string" || typeof setting.value === "number" || typeof setting.value === "boolean" ? String(setting.value) : fallback;
  };

  return (
    <>
      <AdminPageHeader title="Configuracion" eyebrow="Sistema / Configuracion" />
      <form className="admin-form-panel settings" action={saveSettingsAction}>
        <label>Shop name<input name="shop_name" defaultValue={value("shop_name", "Shop NeumoPractice")} /></label>
        <label>Support email<input name="support_email" type="email" defaultValue={value("support_email", "ventas@neumopractice.com")} /></label>
        <label>Support WhatsApp<input name="support_whatsapp" defaultValue={value("support_whatsapp")} /></label>
        <label>WhatsApp Business number<input name="whatsapp_business_number" defaultValue={value("whatsapp_business_number")} /></label>
        <label>Local shipping city<input name="local_shipping_city" defaultValue={value("local_shipping_city", "Cancun")} /></label>
        <label>Cancún shipping cents<input name="local_shipping_fee_cents" type="number" step="1" defaultValue={value("local_shipping_fee_cents", "14900")} /></label>
        <label>National shipping cents<input name="national_shipping_fee_cents" type="number" step="1" defaultValue={value("national_shipping_fee_cents", "18900")} /></label>
        <label>Currency<input name="currency" defaultValue={value("currency", "MXN")} /></label>
        <label>
          Checkout mode
          <select name="checkout_mode" defaultValue={value("checkout_mode", "demo")}>
            <option value="demo">demo</option>
            <option value="mercadopago">Mercado Pago</option>
          </select>
        </label>
        <label><input type="checkbox" name="storefront_enabled" defaultChecked={value("storefront_enabled", "true") === "true"} /> Storefront enabled</label>
        <label><input type="checkbox" name="checkout_enabled" defaultChecked={value("checkout_enabled", "true") === "true"} /> Checkout enabled</label>
        <label><input type="checkbox" name="orders_enabled" defaultChecked={value("orders_enabled", "true") === "true"} /> Orders enabled</label>
        <label><input type="checkbox" name="local_shipping_enabled" defaultChecked={value("local_shipping_enabled", "true") === "true"} /> Local shipping enabled</label>
        <label><input type="checkbox" name="free_shipping_enabled" defaultChecked={value("free_shipping_enabled", "false") === "true"} /> Free shipping enabled</label>
        <button className="admin-primary-button" type="submit">Guardar configuracion</button>
      </form>
    </>
  );
}

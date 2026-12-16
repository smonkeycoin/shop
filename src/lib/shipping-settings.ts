import "server-only";

import { defaultShippingSettings, type ShippingSettings } from "@/lib/commerce";
import { createPublicServerClient } from "@/lib/supabase/public-server";

export type PublicShippingSettings = ShippingSettings & {
  localShippingSla: string;
  nationalShippingSla: string;
};

const SHIPPING_SETTING_KEYS = [
  "local_shipping_city",
  "local_shipping_fee_cents",
  "national_shipping_fee_cents",
  "local_shipping_enabled",
  "shipping_sla",
  "local_shipping_sla",
  "national_shipping_sla",
];

const DEFAULT_NATIONAL_SHIPPING_SLA = "2–5 días hábiles";

export async function getPublicShippingSettings(): Promise<PublicShippingSettings> {
  try {
    const supabase = createPublicServerClient();
    const { data, error } = await supabase
      .from("shop_settings")
      .select("key,value")
      .in("key", SHIPPING_SETTING_KEYS);

    if (error) {
      return getDefaultPublicShippingSettings();
    }

    const values = new Map((data ?? []).map((setting) => [setting.key, setting.value]));
    const localFeeCents = jsonToNumber(values.get("local_shipping_fee_cents"));
    const nationalFeeCents = jsonToNumber(values.get("national_shipping_fee_cents"));
    const sharedSla = jsonToString(values.get("shipping_sla"));

    return {
      localShippingCity: jsonToString(values.get("local_shipping_city")) || defaultShippingSettings.localShippingCity,
      localShippingCost: centsToPesos(localFeeCents, defaultShippingSettings.localShippingCost),
      nationalShippingCost: centsToPesos(nationalFeeCents, defaultShippingSettings.nationalShippingCost),
      localShippingEnabled: jsonToBoolean(values.get("local_shipping_enabled"), defaultShippingSettings.localShippingEnabled),
      localShippingSla: jsonToString(values.get("local_shipping_sla")) || sharedSla,
      nationalShippingSla: jsonToString(values.get("national_shipping_sla")) || sharedSla || DEFAULT_NATIONAL_SHIPPING_SLA,
    };
  } catch {
    return getDefaultPublicShippingSettings();
  }
}

function getDefaultPublicShippingSettings(): PublicShippingSettings {
  return {
    ...defaultShippingSettings,
    localShippingSla: "",
    nationalShippingSla: DEFAULT_NATIONAL_SHIPPING_SLA,
  };
}

function centsToPesos(value: number | null, fallback: number) {
  return value == null ? fallback : value / 100;
}

function jsonToString(value: unknown) {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  return "";
}

function jsonToNumber(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function jsonToBoolean(value: unknown, fallback: boolean) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") return value.toLowerCase() === "true";
  return fallback;
}

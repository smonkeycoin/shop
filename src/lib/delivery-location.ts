export type DeliveryCoordinates = {
  lat: number | null;
  lng: number | null;
};

export type DeliveryLocationSnapshot = DeliveryCoordinates & {
  googlePlaceId?: string | null;
  googleFormattedAddress?: string | null;
  locationConfirmed: boolean;
  locationConfirmedAt?: string | null;
};

export type DeliveryAddressForValidation = {
  city?: string | null;
  state?: string | null;
};

export const CANCUN_DELIVERY_CENTER = { lat: 21.1619, lng: -86.8515 };

export const CANCUN_DELIVERY_BOUNDS = {
  north: 21.28,
  south: 20.92,
  east: -86.72,
  west: -87.08,
};

const LOCATION_FIELDS = new Set([
  "street",
  "exteriorNumber",
  "interiorNumber",
  "neighborhood",
  "postalCode",
  "city",
  "state",
]);

export function normalizeDeliveryText(value?: string | null) {
  return (value ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase();
}

export function isCancunLocalAddress(address: DeliveryAddressForValidation) {
  const city = normalizeDeliveryText(address.city);
  const state = normalizeDeliveryText(address.state);
  const cityMatches = city === "cancun" || city === "benito juarez" || city.includes("cancun");
  const stateMatches = !state || state === "quintana roo" || state === "q roo" || state === "q. roo";

  return cityMatches && stateMatches;
}

export function isValidLatitude(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= -90 && value <= 90;
}

export function isValidLongitude(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= -180 && value <= 180;
}

export function isWithinCancunDeliveryBounds(location: DeliveryCoordinates) {
  if (!isValidLatitude(location.lat) || !isValidLongitude(location.lng)) return false;

  return (
    location.lat >= CANCUN_DELIVERY_BOUNDS.south &&
    location.lat <= CANCUN_DELIVERY_BOUNDS.north &&
    location.lng >= CANCUN_DELIVERY_BOUNDS.west &&
    location.lng <= CANCUN_DELIVERY_BOUNDS.east
  );
}

export function validateLocalDeliveryLocation({
  address,
  location,
  mapsEnabled,
  shippingZone,
}: {
  address: DeliveryAddressForValidation;
  location?: DeliveryLocationSnapshot | null;
  mapsEnabled: boolean;
  shippingZone?: string | null;
}) {
  if (shippingZone !== "cancun_local") {
    return { ok: true as const };
  }

  if (!mapsEnabled) {
    return { ok: false as const, code: "delivery_location_unavailable", message: "No pudimos cargar el mapa. Intenta nuevamente." };
  }

  if (!location?.locationConfirmed) {
    return { ok: false as const, code: "delivery_location_unconfirmed", message: "Confirma el punto exacto de entrega." };
  }

  if (!isValidLatitude(location.lat)) {
    return { ok: false as const, code: "delivery_lat_invalid", message: "La latitud de entrega no es válida." };
  }

  if (!isValidLongitude(location.lng)) {
    return { ok: false as const, code: "delivery_lng_invalid", message: "La longitud de entrega no es válida." };
  }

  if (!isCancunLocalAddress(address) || !isWithinCancunDeliveryBounds(location)) {
    return {
      ok: false as const,
      code: "delivery_location_outside_cancun",
      message: "Este punto está fuera de nuestra zona de entrega local. Revisa la ubicación.",
    };
  }

  return { ok: true as const };
}

export function shouldInvalidateLocationForField(field: string) {
  return LOCATION_FIELDS.has(field);
}

export function getGoogleMapsUrl(location: DeliveryCoordinates & { googlePlaceId?: string | null }) {
  if (!isValidLatitude(location.lat) || !isValidLongitude(location.lng)) return null;

  const query = `${location.lat},${location.lng}`;
  const params = new URLSearchParams({ api: "1", query });

  if (location.googlePlaceId) {
    params.set("query_place_id", location.googlePlaceId);
  }

  return `https://www.google.com/maps/search/?${params.toString()}`;
}

export function sanitizeLocationForAnalytics<T extends Record<string, unknown>>(payload: T) {
  const clone = { ...payload };
  delete clone.delivery_lat;
  delete clone.delivery_lng;
  delete clone.deliveryLat;
  delete clone.deliveryLng;
  delete clone.google_place_id;
  delete clone.googlePlaceId;
  delete clone.google_formatted_address;
  delete clone.googleFormattedAddress;
  delete clone.location_confirmed_at;
  delete clone.locationConfirmedAt;
  return clone;
}

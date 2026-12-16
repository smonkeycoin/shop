import assert from "node:assert/strict";
import test from "node:test";
import {
  getGoogleMapsUrl,
  sanitizeLocationForAnalytics,
  shouldInvalidateLocationForField,
  validateLocalDeliveryLocation,
} from "../../src/lib/delivery-location";

const confirmedCancunLocation = {
  lat: 21.1619,
  lng: -86.8515,
  googlePlaceId: "place-123",
  googleFormattedAddress: "Av. Bonampak 120, Cancún, Quintana Roo, México",
  locationConfirmed: true,
  locationConfirmedAt: "2026-08-17T12:00:00.000Z",
};

test("Cancún local delivery requires confirmed coordinates", () => {
  const result = validateLocalDeliveryLocation({
    address: { city: "Cancún", state: "Quintana Roo" },
    location: null,
    mapsEnabled: true,
    shippingZone: "cancun_local",
  });

  assert.equal(result.ok, false);
  assert.equal(result.code, "delivery_location_unconfirmed");
});

test("Cancún local delivery accepts a confirmed in-zone pin", () => {
  const result = validateLocalDeliveryLocation({
    address: { city: "Cancun", state: "Quintana Roo" },
    location: confirmedCancunLocation,
    mapsEnabled: true,
    shippingZone: "cancun_local",
  });

  assert.equal(result.ok, true);
});

test("national delivery does not require coordinates", () => {
  const result = validateLocalDeliveryLocation({
    address: { city: "Mérida", state: "Yucatán" },
    location: null,
    mapsEnabled: false,
    shippingZone: "national",
  });

  assert.equal(result.ok, true);
});

test("validates invalid lat and lng", () => {
  const invalidLat = validateLocalDeliveryLocation({
    address: { city: "Cancún", state: "Quintana Roo" },
    location: { ...confirmedCancunLocation, lat: 91 },
    mapsEnabled: true,
    shippingZone: "cancun_local",
  });
  const invalidLng = validateLocalDeliveryLocation({
    address: { city: "Cancún", state: "Quintana Roo" },
    location: { ...confirmedCancunLocation, lng: -181 },
    mapsEnabled: true,
    shippingZone: "cancun_local",
  });

  assert.equal(invalidLat.code, "delivery_lat_invalid");
  assert.equal(invalidLng.code, "delivery_lng_invalid");
});

test("rejects a local address with a pin outside Cancún bounds", () => {
  const result = validateLocalDeliveryLocation({
    address: { city: "Cancún", state: "Quintana Roo" },
    location: { ...confirmedCancunLocation, lat: 20.63, lng: -87.07 },
    mapsEnabled: true,
    shippingZone: "cancun_local",
  });

  assert.equal(result.ok, false);
  assert.equal(result.code, "delivery_location_outside_cancun");
});

test("address changes invalidate confirmation", () => {
  assert.equal(shouldInvalidateLocationForField("street"), true);
  assert.equal(shouldInvalidateLocationForField("postalCode"), true);
  assert.equal(shouldInvalidateLocationForField("customerNotes"), false);
});

test("generates official Google Maps URL", () => {
  assert.equal(
    getGoogleMapsUrl(confirmedCancunLocation),
    "https://www.google.com/maps/search/?api=1&query=21.1619%2C-86.8515&query_place_id=place-123",
  );
});

test("removes location fields from analytics payload", () => {
  const payload = sanitizeLocationForAnalytics({
    event: "checkout_started",
    delivery_lat: 21.1,
    deliveryLng: -86.8,
    google_place_id: "place-123",
    value: 798,
  });

  assert.deepEqual(payload, {
    event: "checkout_started",
    value: 798,
  });
});

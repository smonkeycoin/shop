"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, LocateFixed, MapPin, RotateCw } from "lucide-react";
import {
  CANCUN_DELIVERY_CENTER,
  getGoogleMapsUrl,
  isWithinCancunDeliveryBounds,
  type DeliveryLocationSnapshot,
} from "@/lib/delivery-location";

type AddressPatch = Partial<{
  street: string;
  exteriorNumber: string;
  neighborhood: string;
  postalCode: string;
  city: string;
  state: string;
}>;

type DeliveryLocationPickerProps = {
  apiKey?: string;
  error?: string;
  location: DeliveryLocationSnapshot | null;
  mapId?: string;
  onAddressPatch: (patch: AddressPatch) => void;
  onLocationChange: (location: DeliveryLocationSnapshot | null) => void;
};

type GoogleMapsNamespace = {
  maps: {
    Map: new (element: HTMLElement, options: Record<string, unknown>) => GoogleMapInstance;
    importLibrary: (library: "places" | "maps" | "marker") => Promise<Record<string, unknown>>;
  };
};

type GoogleMapInstance = {
  addListener: (eventName: string, handler: (event: { latLng?: GoogleLatLngValue }) => void) => { remove: () => void };
  fitBounds: (bounds: unknown) => void;
  panTo: (position: GoogleLatLngLiteral) => void;
  setCenter: (position: GoogleLatLngLiteral) => void;
  setZoom: (zoom: number) => void;
};

type GoogleLatLngLiteral = {
  lat: number;
  lng: number;
};

type GoogleLatLngValue = GoogleLatLngLiteral | {
  lat: () => number;
  lng: () => number;
};

type GoogleMarkerInstance = {
  position?: GoogleLatLngValue | null;
  addListener: (eventName: string, handler: (event?: { latLng?: GoogleLatLngValue }) => void) => { remove: () => void };
  setPosition?: (position: GoogleLatLngLiteral) => void;
};

type GooglePlaceAutocompleteElement = HTMLElement & {
  includedRegionCodes?: string[];
  locationBias?: { center: GoogleLatLngLiteral; radius: number } | null;
  placeholder?: string;
};

declare global {
  interface Window {
    google?: GoogleMapsNamespace;
    __NEUMOPRACTICE_GOOGLE_MAPS_MOCK__?: boolean;
  }
}

let googleMapsPromise: Promise<GoogleMapsNamespace> | null = null;

export function LocalDeliveryLocationPicker({
  apiKey,
  error,
  location,
  mapId,
  onAddressPatch,
  onLocationChange,
}: DeliveryLocationPickerProps) {
  const autocompleteRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<HTMLDivElement | null>(null);
  const markerRef = useRef<GoogleMarkerInstance | null>(null);
  const latestLocationRef = useRef<DeliveryLocationSnapshot | null>(location);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error" | "missing-key">("idle");
  const [retryCount, setRetryCount] = useState(0);
  const [internalError, setInternalError] = useState("");
  const mapsMocked = typeof window !== "undefined" && Boolean(window.__NEUMOPRACTICE_GOOGLE_MAPS_MOCK__);
  const effectiveStatus = mapsMocked ? "ready" : !apiKey ? "missing-key" : status;
  const mapsLink = useMemo(() => getGoogleMapsUrl(location ?? { lat: null, lng: null }), [location]);

  useEffect(() => {
    latestLocationRef.current = location;
  }, [location]);

  useEffect(() => {
    if (mapsMocked) {
      return;
    }

    if (!apiKey) {
      return;
    }

    const googleMapsApiKey = apiKey;
    let cancelled = false;
    const listeners: Array<{ remove: () => void }> = [];

    async function initialize() {
      if (!mapRef.current || !autocompleteRef.current) return;
      setStatus("loading");
      setInternalError("");

      try {
        const google = await loadGoogleMaps(googleMapsApiKey);
        if (cancelled || !mapRef.current || !autocompleteRef.current) return;

        const { Map: GoogleMap } = await google.maps.importLibrary("maps");
        if (cancelled || !mapRef.current || !autocompleteRef.current) return;

        const MapConstructor = (GoogleMap ?? google.maps.Map) as new (
          element: HTMLElement,
          options: Record<string, unknown>,
        ) => GoogleMapInstance;

        const map = new MapConstructor(mapRef.current, {
          center: getInitialPosition(latestLocationRef.current),
          zoom: 14,
          clickableIcons: false,
          fullscreenControl: false,
          mapTypeControl: false,
          streetViewControl: false,
          ...(mapId ? { mapId } : {}),
        });
        const marker = await createDeliveryMarker({ map, mapId, position: getInitialPosition(latestLocationRef.current) });
        markerRef.current = marker;

        listeners.push(map.addListener("click", (event) => {
          const nextPosition = toLatLngLiteral(event.latLng);
          if (nextPosition) movePin(nextPosition, { confirmed: false });
        }));

        listeners.push(marker.addListener("dragend", (event) => {
          const nextPosition = toLatLngLiteral(event?.latLng ?? marker.position);
          if (nextPosition) movePin(nextPosition, { confirmed: false });
        }));

        setStatus("ready");

        try {
          const { PlaceAutocompleteElement } = await google.maps.importLibrary("places");
          if (cancelled || !autocompleteRef.current) return;
          const autocomplete = new (PlaceAutocompleteElement as new () => GooglePlaceAutocompleteElement)();
          autocomplete.includedRegionCodes = ["mx"];
          autocomplete.locationBias = { center: CANCUN_DELIVERY_CENTER, radius: 35000 };
          autocomplete.placeholder = "Busca tu dirección";
          autocomplete.className = "google-place-autocomplete";
          autocompleteRef.current.replaceChildren(autocomplete);

          autocomplete.addEventListener("gmp-select", async (event: Event) => {
            const placePrediction = (event as Event & { placePrediction?: { toPlace: () => GooglePlace } }).placePrediction;
            const place = placePrediction?.toPlace();
            if (!place) return;
            await place.fetchFields({ fields: ["id", "formattedAddress", "location", "addressComponents"] });
            const nextPosition = toLatLngLiteral(place.location);
            if (!nextPosition) return;
            map.panTo(nextPosition);
            map.setZoom(16);
            movePin(nextPosition, {
              confirmed: false,
              googleFormattedAddress: place.formattedAddress ?? null,
              googlePlaceId: place.id ?? null,
            });
            onAddressPatch(addressPatchFromComponents(place.addressComponents ?? []));
          });
        } catch (placesError) {
          reportGoogleMapsError("places", placesError);
          autocompleteRef.current?.replaceChildren();
        }
      } catch (mapsError) {
        reportGoogleMapsError("map", mapsError);
        if (!cancelled) {
          setStatus("error");
          setInternalError("No pudimos cargar el mapa. Intenta nuevamente.");
        }
      }
    }

    function movePin(
      position: GoogleLatLngLiteral,
      options: { confirmed: boolean; googleFormattedAddress?: string | null; googlePlaceId?: string | null },
    ) {
      setMarkerPosition(markerRef.current, position);
      onLocationChange({
        lat: position.lat,
        lng: position.lng,
        googleFormattedAddress: options.googleFormattedAddress ?? latestLocationRef.current?.googleFormattedAddress ?? null,
        googlePlaceId: options.googlePlaceId ?? latestLocationRef.current?.googlePlaceId ?? null,
        locationConfirmed: options.confirmed,
        locationConfirmedAt: options.confirmed ? new Date().toISOString() : null,
      });
    }

    initialize();

    return () => {
      cancelled = true;
      listeners.forEach((listener) => listener.remove());
    };
  }, [apiKey, mapId, mapsMocked, onAddressPatch, onLocationChange, retryCount]);

  function confirmCurrentLocation() {
    const current = mapsMocked
      ? location ?? mockLocation()
      : {
        lat: location?.lat ?? null,
        lng: location?.lng ?? null,
        googleFormattedAddress: location?.googleFormattedAddress ?? null,
        googlePlaceId: location?.googlePlaceId ?? null,
      };

    if (!isWithinCancunDeliveryBounds(current)) {
      setInternalError("Este punto está fuera de nuestra zona de entrega local. Revisa la ubicación.");
      return;
    }

    setInternalError("");
    onLocationChange({
      ...current,
      locationConfirmed: true,
      locationConfirmedAt: new Date().toISOString(),
    });
  }

  function resetMockPin() {
    const next = mockLocation();
    onAddressPatch({
      street: "Av. Bonampak",
      exteriorNumber: "120",
      neighborhood: "Centro",
      postalCode: "77500",
      city: "Cancún",
      state: "Quintana Roo",
    });
    onLocationChange(next);
  }

  function retryMapLoad() {
    resetGoogleMapsLoader();
    setInternalError("");
    setStatus("idle");
    setRetryCount((current) => current + 1);
  }

  const helperText = getStatusText(effectiveStatus, internalError || error);

  return (
    <div className="local-delivery-picker" data-testid="local-delivery-picker">
      <div className="local-delivery-header">
        <div>
          <span>MAPA</span>
          <strong>Confirma el punto exacto de entrega</strong>
          <p>Arrastra el pin hasta la entrada donde quieres recibir tu pedido.</p>
        </div>
        <StatusPill confirmed={Boolean(location?.locationConfirmed)} />
      </div>

      <label className="checkout-field local-autocomplete-field">
        <span>Busca tu dirección</span>
        {mapsMocked ? (
          <button className="button-secondary" type="button" onClick={resetMockPin}>
            Usar dirección mock Cancún
          </button>
        ) : (
          <div ref={autocompleteRef} className="google-place-autocomplete-shell" />
        )}
      </label>

      <div className={`delivery-map-shell status-${effectiveStatus}`}>
        {mapsMocked ? (
          <button className="mock-map-surface" type="button" onClick={() => onLocationChange({ ...mockLocation(), locationConfirmed: false })}>
            <MapPin size={24} aria-hidden="true" />
            Toca para mover el pin mock
          </button>
        ) : (
          <div ref={mapRef} className="delivery-map-canvas" aria-label="Mapa de ubicación de entrega" />
        )}
        {effectiveStatus === "loading" ? <span className="delivery-map-overlay">Cargando mapa...</span> : null}
        {effectiveStatus === "missing-key" ? <span className="delivery-map-overlay">Ubicación exacta no disponible.</span> : null}
        {effectiveStatus === "error" ? <span className="delivery-map-overlay">No pudimos cargar el mapa. Intenta nuevamente.</span> : null}
      </div>

      <div className="delivery-location-actions">
        <button className="button-secondary" type="button" onClick={confirmCurrentLocation} disabled={effectiveStatus !== "ready" || (location?.lat == null && !mapsMocked)}>
          <LocateFixed size={16} aria-hidden="true" />
          Confirmar ubicación
        </button>
        {effectiveStatus === "error" ? (
          <button className="button-secondary" type="button" onClick={retryMapLoad}>
            <RotateCw size={16} aria-hidden="true" />
            Intentar nuevamente
          </button>
        ) : null}
        {mapsLink ? (
          <a className="button-secondary" href={mapsLink} target="_blank" rel="noreferrer">
            Abrir en Google Maps
          </a>
        ) : null}
      </div>

      {helperText ? <p className={location?.locationConfirmed ? "field-success" : "field-error"}>{helperText}</p> : null}
      <p className="delivery-privacy-note">La ubicación exacta sólo se usa para preparar la entrega local.</p>
    </div>
  );
}

type GooglePlace = {
  id?: string | null;
  formattedAddress?: string | null;
  location?: GoogleLatLngValue | null;
  addressComponents?: Array<{
    longText?: string;
    shortText?: string;
    types?: string[];
  }>;
  fetchFields: (options: { fields: string[] }) => Promise<void>;
};

function StatusPill({ confirmed }: { confirmed: boolean }) {
  return confirmed ? (
    <span className="delivery-location-pill confirmed"><CheckCircle2 size={15} aria-hidden="true" /> Ubicación confirmada</span>
  ) : (
    <span className="delivery-location-pill">Ubicación sin confirmar</span>
  );
}

function getStatusText(status: string, error?: string) {
  if (error) return error;
  if (status === "missing-key") return "No pudimos cargar el mapa. Intenta nuevamente.";
  return "";
}

function getInitialPosition(location: DeliveryLocationSnapshot | null): GoogleLatLngLiteral {
  if (typeof location?.lat === "number" && typeof location.lng === "number") {
    return { lat: location.lat, lng: location.lng };
  }
  return CANCUN_DELIVERY_CENTER;
}

function toLatLngLiteral(value?: GoogleLatLngValue | null): GoogleLatLngLiteral | null {
  if (!value) return null;
  if (typeof value.lat === "function" && typeof value.lng === "function") {
    return { lat: value.lat(), lng: value.lng() };
  }
  if (typeof value.lat === "number" && typeof value.lng === "number") {
    return { lat: value.lat, lng: value.lng };
  }
  return null;
}

function addressPatchFromComponents(components: NonNullable<GooglePlace["addressComponents"]>): AddressPatch {
  const find = (type: string) => components.find((component) => component.types?.includes(type));
  const streetNumber = find("street_number")?.longText ?? "";
  const route = find("route")?.longText ?? "";
  return {
    street: route,
    exteriorNumber: streetNumber,
    neighborhood: find("sublocality")?.longText ?? find("neighborhood")?.longText ?? "",
    postalCode: find("postal_code")?.longText ?? "",
    city: find("locality")?.longText ?? find("administrative_area_level_2")?.longText ?? "Cancún",
    state: find("administrative_area_level_1")?.longText ?? "Quintana Roo",
  };
}

function loadGoogleMaps(apiKey: string) {
  if (window.google?.maps?.importLibrary) {
    return Promise.resolve(window.google);
  }

  if (!googleMapsPromise) {
    googleMapsPromise = new Promise((resolve, reject) => {
      const existingScript = document.querySelector<HTMLScriptElement>("script[data-neumopractice-google-maps]");
      if (existingScript) {
        existingScript.addEventListener("load", () => waitForGoogleMapsImportLibrary().then(resolve, reject));
        existingScript.addEventListener("error", () => reject(new Error("google_maps_load_failed")));
        if (window.google) {
          waitForGoogleMapsImportLibrary().then(resolve, reject);
        }
        return;
      }

      const script = document.createElement("script");
      const params = new URLSearchParams({
        key: apiKey,
        v: "weekly",
        libraries: "places,marker",
        loading: "async",
      });
      script.src = `https://maps.googleapis.com/maps/api/js?${params.toString()}`;
      script.async = true;
      script.defer = true;
      script.dataset.neumopracticeGoogleMaps = "true";
      script.addEventListener("load", () => waitForGoogleMapsImportLibrary().then(resolve, reject));
      script.addEventListener("error", () => reject(new Error("google_maps_load_failed")));
      document.head.appendChild(script);
    });
  }

  return googleMapsPromise;
}

function waitForGoogleMapsImportLibrary(timeoutMs = 8000): Promise<GoogleMapsNamespace> {
  const startedAt = Date.now();

  return new Promise((resolve, reject) => {
    function check() {
      if (window.google?.maps?.importLibrary) {
        resolve(window.google);
        return;
      }

      if (Date.now() - startedAt > timeoutMs) {
        reject(new Error(window.google ? "google_maps_import_library_missing" : "google_maps_missing"));
        return;
      }

      window.setTimeout(check, 50);
    }

    check();
  });
}

async function createDeliveryMarker({
  map,
  mapId,
  position,
}: {
  map: GoogleMapInstance;
  mapId?: string;
  position: GoogleLatLngLiteral;
}) {
  const markerLib = await window.google?.maps.importLibrary("marker");
  const AdvancedMarkerElement = markerLib?.AdvancedMarkerElement as (new (options: Record<string, unknown>) => GoogleMarkerInstance) | undefined;
  const LegacyMarker = markerLib?.Marker as (new (options: Record<string, unknown>) => GoogleMarkerInstance) | undefined;

  if (AdvancedMarkerElement && mapId) {
    return new AdvancedMarkerElement({
      map,
      position,
      gmpDraggable: true,
      title: "Punto exacto de entrega",
    });
  }

  if (LegacyMarker) {
    return new LegacyMarker({
      map,
      position,
      draggable: true,
      title: "Punto exacto de entrega",
    });
  }

  if (AdvancedMarkerElement) {
    return new AdvancedMarkerElement({
      map,
      position,
      gmpDraggable: true,
      title: "Punto exacto de entrega",
    });
  }

  throw new Error("google_marker_unavailable");
}

function setMarkerPosition(marker: GoogleMarkerInstance | null, position: GoogleLatLngLiteral) {
  if (!marker) return;
  if (typeof marker.setPosition === "function") {
    marker.setPosition(position);
    return;
  }
  marker.position = position;
}

function resetGoogleMapsLoader() {
  googleMapsPromise = null;
}

function reportGoogleMapsError(scope: "map" | "places", error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  const name = error instanceof Error ? error.name : "GoogleMapsError";
  const code = sanitizeGoogleMapsError(`${name}: ${message}`);
  if (process.env.NODE_ENV === "production") return;
  console.warn("google_maps_delivery_location_error", { scope, code });
}

function sanitizeGoogleMapsError(value: string) {
  return value
    .replace(/key=([^&\s]+)/g, "key=<redacted>")
    .replace(/AIza[0-9A-Za-z_-]+/g, "<redacted-google-key>")
    .slice(0, 260);
}

function mockLocation(): DeliveryLocationSnapshot {
  return {
    lat: 21.1619,
    lng: -86.8515,
    googlePlaceId: "mock-cancun-place",
    googleFormattedAddress: "Av. Bonampak 120, Centro, Cancún, Quintana Roo, México",
    locationConfirmed: false,
    locationConfirmedAt: null,
  };
}

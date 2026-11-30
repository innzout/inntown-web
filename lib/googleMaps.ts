// Loads the Google Maps JavaScript API once, on the pages that show a map.
//
// The key is a browser key: Google's Maps JavaScript API runs in the page, so the key is always
// visible to the browser. It is protected by its restrictions in Google Cloud, not by hiding it:
// HTTP referrers (only InnTown's web addresses) and API restriction (Maps JavaScript API only).
// It lives only in NEXT_PUBLIC_GOOGLE_MAPS_KEY (.env.local / the host's env settings), never in code.

const KEY = (process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY ?? "").trim();
const CALLBACK = "__inntownMapsReady";

export const mapsConfigured = KEY !== "";

let loading: Promise<typeof google.maps> | null = null;

/** Resolves with google.maps; rejects when there is no key or the script cannot load. */
export function loadGoogleMaps(): Promise<typeof google.maps> {
  if (typeof window === "undefined") return Promise.reject(new Error("no browser"));
  if (!mapsConfigured) return Promise.reject(new Error("maps_off"));
  if (window.google?.maps?.Map) return Promise.resolve(window.google.maps);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const w = window as unknown as Record<string, unknown>;
    w[CALLBACK] = () => {
      delete w[CALLBACK];
      resolve(window.google.maps);
    };
    const s = document.createElement("script");
    const q = new URLSearchParams({ key: KEY, v: "weekly", loading: "async", callback: CALLBACK, region: "IN" });
    s.src = `https://maps.googleapis.com/maps/api/js?${q}`;
    s.async = true;
    s.onerror = () => {
      loading = null; // let a later visit try again
      s.remove();
      reject(new Error("maps_unavailable"));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/**
 * Where a typed address is, for "Find on map" (the hotel then drags the pin onto its entrance).
 * Uses the Maps JavaScript API's Geocoder, so the browser key needs the Geocoding API allowed too.
 * Throws an Error with a message the hotel can act on.
 */
export async function findAddress(text: string): Promise<{ lat: number; lng: number }> {
  const g = await loadGoogleMaps().catch(() => {
    throw new Error("The map is not available right now. Tap the map or use your location instead.");
  });
  try {
    const { results } = await new g.Geocoder().geocode({ address: text, componentRestrictions: { country: "IN" }, region: "IN" });
    const at = results[0]?.geometry.location;
    if (!at) throw new Error("none");
    return { lat: at.lat(), lng: at.lng() };
  } catch (e) {
    const code = (e as { code?: string }).code ?? "";
    if (code === "REQUEST_DENIED") throw new Error("Address search is not set up on this site yet. Tap the map or use your location instead.");
    throw new Error("Could not find that address. Add the area and town, or tap the map.");
  }
}

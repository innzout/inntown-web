import type { Pin } from "@/components/MapPicker";

/** Where this device is now ("Use my location"). Rejects with a message to show the hotel. */
export function findMe(): Promise<Pin> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      return reject(new Error("This browser cannot share its location. Tap the map to place the pin."));
    }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      (e) => reject(new Error(e.code === e.PERMISSION_DENIED
        ? "Location permission was refused. Tap the map to place the pin on your hotel."
        : "Could not find your location. Tap the map to place the pin on your hotel.")),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  });
}

/** What a hotel's location check means for it, in one line (null when there is nothing to say). */
export function locationMessage(h: { location_status?: string; location_note?: string; new_lat?: number }): { tone: "info" | "warn"; text: string } | null {
  if (h.location_status === "pending") return { tone: "info", text: "InnZout is checking your location, usually within a day. You can set up your menu meanwhile; you can open once it is approved." };
  if (h.location_status === "rejected") return { tone: "warn", text: `Your location was not approved: ${h.location_note || "the pin is not on the hotel"} Fix the pin in Store settings and save to send it again.` };
  if (h.new_lat != null) return { tone: "info", text: "Your new location is waiting for InnZout's check. Orders keep coming at your current location meanwhile." };
  return null;
}

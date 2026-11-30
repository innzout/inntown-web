"use client";

import { useEffect, useRef, useState } from "react";
import { loadGoogleMaps, mapsConfigured } from "@/lib/googleMaps";

export interface Pin { lat: number; lng: number }

// Where the map opens with no pin yet: all of India, so any hotel can find itself.
const INDIA = { lat: 22.5, lng: 79, zoom: 5 };
const PIN_ZOOM = 17;
const PIN = "#1F6B47"; // leaf, the map-pin colour in the apps
const OTHER_PIN = "#8C8471";

const pinIcon = (color: string): google.maps.Icon => ({
  url:
    "data:image/svg+xml;charset=UTF-8," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="34" height="46" viewBox="0 0 34 46"><path d="M17 45C17 45 33 27 33 17A16 16 0 0 0 1 17C1 27 17 45 17 45Z" fill="${color}" stroke="#fff" stroke-width="2"/><circle cx="17" cy="17" r="6" fill="#fff"/></svg>`,
    ),
  scaledSize: new google.maps.Size(34, 46),
  anchor: new google.maps.Point(17, 45),
});

/**
 * A Google map to place a hotel's pin: tap the map or drag the pin. [value] null shows India and no
 * pin. [other] shows a second, grey pin (Ops: the checked location next to a requested move).
 * Without a Maps key (or if Google cannot load) it says so; "Use my location" still sets the pin.
 */
export function MapPicker({ value, onChange, other, readOnly = false, height = 280, label = "Hotel location on the map" }: {
  value: Pin | null; onChange?: (p: Pin) => void; other?: Pin | null; readOnly?: boolean; height?: number; label?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<google.maps.Map | null>(null);
  const marker = useRef<google.maps.Marker | null>(null);
  const otherMarker = useRef<google.maps.Marker | null>(null);
  const change = useRef(onChange);
  change.current = onChange;
  // Read-only can change while the map lives (Settings: view, then edit): read it at each tap.
  const locked = useRef(readOnly);
  locked.current = readOnly;
  const [state, setState] = useState<"loading" | "ready" | "off" | "failed">(mapsConfigured ? "loading" : "off");

  useEffect(() => {
    if (!mapsConfigured) return;
    let gone = false;
    loadGoogleMaps().then(
      (g) => {
        if (gone || !box.current || map.current) return;
        map.current = new g.Map(box.current, {
          center: value ?? { lat: INDIA.lat, lng: INDIA.lng },
          zoom: value ? PIN_ZOOM : INDIA.zoom,
          clickableIcons: false, // a tap on a shop's icon should move the pin, not open its card
          streetViewControl: false,
          mapTypeControl: false,
          fullscreenControl: false,
          gestureHandling: "cooperative", // the page still scrolls; two fingers (or Ctrl) move the map
        });
        map.current.addListener("click", (e: google.maps.MapMouseEvent) => {
          if (!locked.current && e.latLng) change.current?.({ lat: e.latLng.lat(), lng: e.latLng.lng() });
        });
        setState("ready");
      },
      () => !gone && setState("failed"),
    );
    return () => {
      gone = true;
      if (map.current) google.maps.event.clearInstanceListeners(map.current);
      marker.current?.setMap(null);
      otherMarker.current?.setMap(null);
      map.current = marker.current = otherMarker.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the pins where the page says (typed location, "Use my location", a drag). Runs after every
  // render: cheap, and it only moves what changed.
  useEffect(() => {
    const m = map.current;
    if (state !== "ready" || !m) return;
    if (value) {
      if (!marker.current) {
        marker.current = new google.maps.Marker({ map: m, position: value, draggable: !readOnly, icon: pinIcon(PIN), title: label });
        marker.current.addListener("dragend", () => {
          const p = marker.current?.getPosition();
          if (p) change.current?.({ lat: p.lat(), lng: p.lng() });
        });
        m.setCenter(value);
        m.setZoom(Math.max(m.getZoom() ?? 0, PIN_ZOOM));
      } else {
        marker.current.setDraggable(!readOnly);
        const p = marker.current.getPosition();
        if (!p || p.lat() !== value.lat || p.lng() !== value.lng) {
          marker.current.setPosition(value);
          m.panTo(value);
        }
      }
    }
    if (other && !otherMarker.current) {
      otherMarker.current = new google.maps.Marker({ map: m, position: other, icon: pinIcon(OTHER_PIN), clickable: false });
    }
  });

  if (state === "off" || state === "failed") {
    return (
      <div className="mapbox mapbox-off" style={{ height }} role="note">
        <p>{state === "off" ? "The map is not set up on this site yet." : "The map could not load. Check your connection and refresh."}</p>
        {value && <p className="muted">Pin: {value.lat.toFixed(5)}, {value.lng.toFixed(5)}</p>}
      </div>
    );
  }
  return <div ref={box} className="mapbox" style={{ height }} role="application" aria-label={label} aria-busy={state === "loading"} />;
}

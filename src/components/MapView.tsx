"use client";

import { useEffect, useMemo } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { MediaItem } from "@/types";

interface Props {
  items: MediaItem[];
  onOpen: (m: MediaItem) => void;
}

// Custom small circular pin styled to the DA'SOUL palette.
const pinIcon = L.divIcon({
  className: "",
  iconSize: [22, 22],
  iconAnchor: [11, 11],
  html: `
    <div style="
      width: 22px;
      height: 22px;
      border-radius: 999px;
      background: radial-gradient(circle at 30% 30%, #F4B482, #C77A3F 60%, #A15A26);
      box-shadow:
        0 0 0 3px rgba(245, 158, 11, 0.35),
        0 4px 12px -2px rgba(0,0,0,0.6);
      border: 1.5px solid rgba(255,255,255,0.85);
    "></div>
  `
});

/** Auto-fits the map to whatever pins are present. */
function FitBounds({ items }: { items: MediaItem[] }) {
  const map = useMap();
  useEffect(() => {
    const pts = items
      .filter((m) => m.latitude != null && m.longitude != null)
      .map((m) => [m.latitude!, m.longitude!] as [number, number]);
    if (pts.length === 0) return;
    if (pts.length === 1) {
      map.setView(pts[0], 12);
    } else {
      const bounds = L.latLngBounds(pts);
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 14 });
    }
  }, [items, map]);
  return null;
}

export function MapView({ items, onOpen }: Props) {
  const pinned = useMemo(
    () =>
      items.filter((m) => m.latitude != null && m.longitude != null),
    [items]
  );

  if (pinned.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center border border-canvas-hairline bg-canvas-soft/40 py-24 text-center">
        <div className="h-[1px] w-12 bg-gradient-to-r from-transparent via-gilt to-transparent" />
        <h3 className="serif-display mt-8 text-2xl italic md:text-3xl">
          Nothing pinned to the map yet.
        </h3>
        <p className="mt-4 max-w-md text-sm font-light leading-relaxed text-ink-muted">
          Memories with a location will appear here. Add a place when uploading
          (e.g. &ldquo;Pangasinan&rdquo;, &ldquo;Kyoto&rdquo;) and it&rsquo;ll
          drop a pin.
        </p>
      </div>
    );
  }

  // Sensible default center — if only one pin, that's it. Otherwise Manila.
  const defaultCenter: [number, number] =
    pinned.length === 1
      ? [pinned[0].latitude!, pinned[0].longitude!]
      : [14.5995, 120.9842];

  return (
    <div className="relative overflow-hidden border border-canvas-hairline">
      <MapContainer
        center={defaultCenter}
        zoom={5}
        scrollWheelZoom
        style={{ height: "70vh", width: "100%", background: "#0F172A" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          subdomains="abcd"
        />
        <FitBounds items={pinned} />
        {pinned.map((m) => (
          <Marker
            key={m.id}
            position={[m.latitude!, m.longitude!]}
            icon={pinIcon}
            eventHandlers={{
              click: () => onOpen(m)
            }}
          >
            <Popup closeButton={false}>
              <div
                onClick={() => onOpen(m)}
                style={{
                  width: 200,
                  cursor: "pointer",
                  fontFamily: "var(--font-sans), system-ui, sans-serif"
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={m.media_type === "video" ? (m.poster_url ?? m.url) : m.url}
                  alt=""
                  style={{
                    width: "100%",
                    height: 130,
                    objectFit: "cover",
                    display: "block"
                  }}
                />
                <div style={{ padding: "8px 10px" }}>
                  {m.caption && (
                    <p
                      style={{
                        margin: 0,
                        fontStyle: "italic",
                        fontFamily: "Georgia, serif",
                        color: "#0F172A",
                        fontSize: 13
                      }}
                    >
                      &ldquo;{m.caption}&rdquo;
                    </p>
                  )}
                  {m.location_name && (
                    <p
                      style={{
                        margin: "6px 0 0",
                        fontSize: 10,
                        letterSpacing: "0.12em",
                        textTransform: "uppercase",
                        color: "#64748B"
                      }}
                    >
                      {m.location_name}
                    </p>
                  )}
                </div>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}

"use client";
import { useEffect } from "react";
import { MapContainer, TileLayer, CircleMarker, Tooltip, Popup } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// Coverage cities with approximate centroids (lat, lng).
export type CityPoint = {
  name: string;
  status: "Live" | "Q2 2026" | "Q3 2026" | "Coming";
  note: string;
  lat: number;
  lng: number;
};

export const COVERAGE_CITIES: CityPoint[] = [
  { name: "Lagos",        status: "Live",    note: "Island & mainland · 24/7 dispatch",   lat: 6.5244,  lng: 3.3792 },
  { name: "Abuja",        status: "Q2 2026", note: "Joining the network this quarter",   lat: 9.0579,  lng: 7.4951 },
  { name: "Port Harcourt",status: "Q3 2026", note: "Verified pros onboarding",            lat: 4.8156,  lng: 7.0498 },
  { name: "Ibadan",       status: "Coming",  note: "Provider waitlist open",              lat: 7.3775,  lng: 3.9470 },
  { name: "Kano",         status: "Coming",  note: "Pilot partners signing",              lat: 12.0022, lng: 8.5920 },
  { name: "Benin City",   status: "Coming",  note: "Expansion roadmap",                   lat: 6.3350,  lng: 5.6037 },
];

const NAVY = "#0A2540";
const GOLD = "#E0B96A";
const EMERALD = "#10B981";

export default function CoverageMap() {
  // Fix leaflet's default icon paths just in case any default markers are used.
  useEffect(() => {
    delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: () => string })._getIconUrl;
    L.Icon.Default.mergeOptions({
      iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
      iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
      shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
    });
  }, []);

  return (
    <MapContainer
      center={[9.082, 8.6753]} // Nigeria geographic center
      zoom={5.5}
      minZoom={4}
      maxZoom={11}
      scrollWheelZoom={false}
      style={{ height: "100%", width: "100%", background: "#E6ECF3" }}
      attributionControl={true}
    >
      <TileLayer
        url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
        subdomains="abcd"
      />
      {COVERAGE_CITIES.map((c) => {
        const isLive = c.status === "Live";
        const color = isLive ? EMERALD : GOLD;
        return (
          <CircleMarker
            key={c.name}
            center={[c.lat, c.lng]}
            radius={isLive ? 11 : 8}
            pathOptions={{
              color: NAVY,
              weight: 2,
              fillColor: color,
              fillOpacity: 0.85,
            }}
          >
            <Tooltip direction="top" offset={[0, -8]} opacity={0.95} permanent={false}>
              <span style={{ fontWeight: 700, color: NAVY }}>{c.name}</span>{" \u00b7 "}
              <span style={{ color: isLive ? "#047857" : "#5C6B7A" }}>{c.status}</span>
            </Tooltip>
            <Popup>
              <div style={{ fontFamily: "Inter, system-ui, sans-serif", minWidth: 180 }}>
                <div style={{ fontWeight: 800, color: NAVY, fontSize: 14 }}>{c.name}</div>
                <div style={{
                  display: "inline-block", marginTop: 4,
                  fontSize: 10, fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase",
                  padding: "2px 6px", borderRadius: 9999,
                  background: isLive ? "#D1FAE5" : "#F1F4F8",
                  color: isLive ? "#047857" : "#2C3845",
                }}>{c.status}</div>
                <div style={{ marginTop: 6, fontSize: 12, color: "#5C6B7A" }}>{c.note}</div>
              </div>
            </Popup>
          </CircleMarker>
        );
      })}
    </MapContainer>
  );
}

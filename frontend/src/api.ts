import axios from "axios";

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL;
export const api = axios.create({ baseURL: `${BASE}/api`, timeout: 30000 });

export function setToken(token: string) {
  if (token) {
    api.defaults.headers.common["Authorization"] = `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common["Authorization"];
  }
}

export const colors = {
  // ── Base (mono, calm) ───────────────────────────────
  bg: "#0B0B0D",
  bgElevated: "#121215",
  surface: "#17171B",
  surfaceAlt: "#1D1D22",
  border: "#26262B",
  borderSoft: "#2A2A2F",
  text: "#F5F5F7",
  textDim: "#9A9AA3",
  textMuted: "#65656C",

  // ── Single chromatic accent: warm amber/gold ─────────
  primary: "#D69E2E",        // muted amber — sole brand accent
  primaryDeep: "#B7791F",    // deeper amber
  primarySoft: "#3A2D14",    // amber-tinted dark surface

  // ── Status (used sparingly) ─────────────────────────
  emergency: "#E03B30",      // toned-down red (only for true SOS)
  emergencyDeep: "#A8261D",
  success: "#3FA66B",        // muted forest green
  warning: "#D69E2E",        // alias of primary — no extra hue
  gold: "#D69E2E",           // alias of primary (back-compat)
};

export const gradients = {
  primary: ["#D69E2E", "#B7791F"] as const,       // amber→deeper amber
  emergency: ["#E03B30", "#A8261D"] as const,     // muted red
  premium: ["#E8B53E", "#B7791F"] as const,       // soft gold (back-compat)
  surface: ["#1D1D22", "#141417"] as const,
};

// Nigeria launch — display prices stored in kobo as ₦
export function formatPrice(kobo: number, withSymbol = true): string {
  const naira = Math.round((kobo || 0) / 100);
  const formatted = naira.toLocaleString("en-NG");
  return withSymbol ? `₦${formatted}` : formatted;
}

export const DEFAULT_LOCATION = {
  lat: 6.5244,
  lng: 3.3792,
  address: "Lagos, Nigeria",
};

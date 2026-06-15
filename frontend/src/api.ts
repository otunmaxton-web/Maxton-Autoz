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
  // ── Pure white base (clean corporate) ───────────────
  bg: "#FFFFFF",          // pure white app background
  bgElevated: "#F8F9FB",  // very light grey-blue tint
  surface: "#FFFFFF",     // cards, sheets, inputs
  surfaceAlt: "#F1F4F8",  // disabled / muted surface (navy tint)
  border: "#E2E6EC",      // hairline divider
  borderSoft: "#EEF1F5",  // very soft separator
  text: "#0A2540",        // primary text — deep navy
  textDim: "#5C6B7A",     // secondary text — slate
  textMuted: "#9AA4B0",   // placeholder / meta text

  // ── Single chromatic accent: navy blue ──────────────
  primary: "#0A2540",     // deep navy — sole brand accent
  primaryDeep: "#061A30",
  primarySoft: "#E6ECF3", // navy-tinted background tint

  // ── Status (used sparingly) ─────────────────────────
  emergency: "#D03A2D",   // muted red (SOS only)
  emergencyDeep: "#A8261D",
  success: "#1E7A4A",     // navy-leaning forest green
  warning: "#0A2540",     // alias of primary — no extra hue
  gold: "#0A2540",        // alias of primary (back-compat)

  // ── Inverse / "on-color" text (used on dark CTAs) ───
  onPrimary: "#FFFFFF",   // text/icon color when sitting on primary bg
  onEmergency: "#FFFFFF", // text/icon on red emergency bg
};

export const gradients = {
  primary: ["#1E3A8A", "#0A2540"] as const,       // royal blue → deep navy
  emergency: ["#E03B30", "#A8261D"] as const,     // muted red
  premium: ["#1E3A8A", "#0A2540"] as const,       // navy gradient
  surface: ["#FFFFFF", "#F1F4F8"] as const,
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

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

// ─── Theme bootstrap (sync, runs at module init) ───────────────────────
// Resolve persisted theme BEFORE any StyleSheet.create runs so all styles
// capture the right palette values from the very first frame.
function _resolveInitialMode(): "light" | "dark" {
  try {
    // Web: localStorage is sync. Native: this branch is skipped (typeof undefined).
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ls: any = typeof globalThis !== "undefined" ? (globalThis as any).localStorage : null;
    const stored = ls?.getItem?.("@maxton:theme-mode") || null;
    let resolved = stored === "dark" ? "dark" : stored === "light" ? "light" : "system";
    if (resolved === "system") {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mm: any = typeof globalThis !== "undefined" ? (globalThis as any).matchMedia : null;
      const prefersDark = mm?.("(prefers-color-scheme: dark)")?.matches;
      resolved = prefersDark ? "dark" : "light";
    }
    return resolved as "light" | "dark";
  } catch {
    return "light";
  }
}

const _initialDark = _resolveInitialMode() === "dark";

const _LIGHT = {
  bg: "#FFFFFF", bgElevated: "#F8F9FB", surface: "#FFFFFF", surfaceAlt: "#F1F4F8",
  border: "#E2E6EC", borderSoft: "#EEF1F5",
  text: "#0A2540", textDim: "#5C6B7A", textMuted: "#9AA4B0",
  primary: "#0A2540", primaryDeep: "#061A30", primarySoft: "#E6ECF3",
  emergency: "#D03A2D", emergencyDeep: "#A8261D", success: "#1E7A4A",
  warning: "#0A2540", gold: "#0A2540", onPrimary: "#FFFFFF", onEmergency: "#FFFFFF",
};
const _DARK = {
  bg: "#121212", bgElevated: "#1A1A1A", surface: "#1E1E1E", surfaceAlt: "#242424",
  border: "#2E2E2E", borderSoft: "#262626",
  text: "#ECECEC", textDim: "#A0A0A8", textMuted: "#6B6B72",
  primary: "#5AA8FF", primaryDeep: "#3D8AE8", primarySoft: "#1A2A40",
  emergency: "#FF6259", emergencyDeep: "#C8261D", success: "#3DD679",
  warning: "#5AA8FF", gold: "#5AA8FF", onPrimary: "#0D1A2E", onEmergency: "#FFFFFF",
};

export const colors = _initialDark ? { ..._DARK } : { ..._LIGHT };

const _LIGHT_GRAD = {
  primary: ["#1E3A8A", "#0A2540"] as [string, string],
  emergency: ["#E03B30", "#A8261D"] as [string, string],
  premium: ["#1E3A8A", "#0A2540"] as [string, string],
  surface: ["#FFFFFF", "#F1F4F8"] as [string, string],
};
const _DARK_GRAD = {
  primary: ["#5AA8FF", "#1E3A8A"] as [string, string],
  emergency: ["#FF6259", "#A8261D"] as [string, string],
  premium: ["#5AA8FF", "#1E3A8A"] as [string, string],
  surface: ["#1E1E1E", "#121212"] as [string, string],
};

export const gradients = _initialDark ? { ..._DARK_GRAD } : { ..._LIGHT_GRAD };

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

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
  bg: "#08080A",
  bgElevated: "#101013",
  surface: "#17171A",
  surfaceAlt: "#1F1F23",
  border: "#27272A",
  borderSoft: "#2A2A2E",
  text: "#FFFFFF",
  textDim: "#A1A1AA",
  textMuted: "#6B6B72",
  primary: "#0A84FF",
  primaryDeep: "#0066CC",
  emergency: "#FF3B30",
  emergencyDeep: "#C8261D",
  success: "#34C759",
  warning: "#FF9F0A",
  gold: "#FFD60A",
};

export const gradients = {
  primary: ["#0A84FF", "#0050C8"] as const,
  emergency: ["#FF453A", "#C8261D"] as const,
  premium: ["#FFD60A", "#FF9F0A"] as const,
  surface: ["#1F1F23", "#141417"] as const,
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

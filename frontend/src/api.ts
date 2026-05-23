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
  bg: "#0A0A0C",
  surface: "#1C1C1E",
  border: "#27272A",
  text: "#FFFFFF",
  textDim: "#A1A1AA",
  primary: "#007AFF",
  emergency: "#FF3B30",
  success: "#34C759",
  warning: "#FF9500",
  gold: "#FFD60A",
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

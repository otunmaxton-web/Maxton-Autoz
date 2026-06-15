// Centralized palettes — light (current default) and dark (premium night)
// Read by ThemeContext; mutated at runtime when user toggles in Account.

export type ThemeMode = "light" | "dark" | "system";

export type Palette = {
  bg: string;
  bgElevated: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  borderSoft: string;
  text: string;
  textDim: string;
  textMuted: string;
  primary: string;
  primaryDeep: string;
  primarySoft: string;
  emergency: string;
  emergencyDeep: string;
  success: string;
  warning: string;
  gold: string;
  onPrimary: string;
  onEmergency: string;
};

export type Gradients = {
  primary: readonly [string, string];
  emergency: readonly [string, string];
  premium: readonly [string, string];
  surface: readonly [string, string];
};

export const LIGHT_PALETTE: Palette = {
  bg: "#FFFFFF",
  bgElevated: "#F8F9FB",
  surface: "#FFFFFF",
  surfaceAlt: "#F1F4F8",
  border: "#E2E6EC",
  borderSoft: "#EEF1F5",
  text: "#0A2540",
  textDim: "#5C6B7A",
  textMuted: "#9AA4B0",
  primary: "#0A2540",
  primaryDeep: "#061A30",
  primarySoft: "#E6ECF3",
  emergency: "#D03A2D",
  emergencyDeep: "#A8261D",
  success: "#1E7A4A",
  warning: "#0A2540",
  gold: "#0A2540",
  onPrimary: "#FFFFFF",
  onEmergency: "#FFFFFF",
};

export const DARK_PALETTE: Palette = {
  // Uniformly dark base — pure black tones, no blue tint
  bg: "#000000",          // pure black app background
  bgElevated: "#0A0A0C",  // slightly elevated
  surface: "#111114",     // cards, sheets, inputs (darker than before)
  surfaceAlt: "#16161A",  // muted surface
  border: "#26262B",      // hairline divider
  borderSoft: "#1C1C20",  // very soft separator
  // Light text on dark
  text: "#FFFFFF",        // primary text — pure white
  textDim: "#A8B0BD",     // secondary text — soft slate
  textMuted: "#71778A",   // placeholder / meta
  // Accent — bright sky blue stands out on black
  primary: "#5AA8FF",
  primaryDeep: "#3D8AE8",
  primarySoft: "#0F1E33", // dark navy tint backdrop
  // Status
  emergency: "#FF5246",
  emergencyDeep: "#C8261D",
  success: "#34C759",
  warning: "#5AA8FF",
  gold: "#5AA8FF",
  onPrimary: "#000000",   // dark text on bright primary buttons
  onEmergency: "#FFFFFF",
};

export const LIGHT_GRADIENTS: Gradients = {
  primary: ["#1E3A8A", "#0A2540"] as const,
  emergency: ["#E03B30", "#A8261D"] as const,
  premium: ["#1E3A8A", "#0A2540"] as const,
  surface: ["#FFFFFF", "#F1F4F8"] as const,
};

export const DARK_GRADIENTS: Gradients = {
  primary: ["#5AA8FF", "#1E3A8A"] as const,
  emergency: ["#FF5246", "#A8261D"] as const,
  premium: ["#5AA8FF", "#1E3A8A"] as const,
  surface: ["#14213A", "#0A1220"] as const,
};

export function paletteFor(mode: ThemeMode, systemIsDark: boolean): Palette {
  if (mode === "light") return LIGHT_PALETTE;
  if (mode === "dark") return DARK_PALETTE;
  return systemIsDark ? DARK_PALETTE : LIGHT_PALETTE;
}

export function gradientsFor(mode: ThemeMode, systemIsDark: boolean): Gradients {
  if (mode === "light") return LIGHT_GRADIENTS;
  if (mode === "dark") return DARK_GRADIENTS;
  return systemIsDark ? DARK_GRADIENTS : LIGHT_GRADIENTS;
}

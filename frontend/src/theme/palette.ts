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
  // Material/iOS dark mode best practices — NEVER pure black for eye comfort
  bg: "#121212",          // recommended dark base (#000000 causes eye strain & OLED smearing on scroll)
  bgElevated: "#1A1A1A",  // one elevation up
  surface: "#1E1E1E",     // cards, sheets, inputs (Material elevation 1)
  surfaceAlt: "#242424",  // hover / disabled surfaces (elevation 2)
  border: "#2E2E2E",      // hairline divider
  borderSoft: "#262626",  // very soft separator
  // Slightly off-white text — 87% & 60% opacity per Material spec
  text: "#ECECEC",        // primary text (87% white-equivalent, easier on eyes than pure white)
  textDim: "#A0A0A8",     // secondary text (60% white)
  textMuted: "#6B6B72",   // disabled / meta (38% white)
  // Accent — bright sky blue stands out on charcoal
  primary: "#5AA8FF",
  primaryDeep: "#3D8AE8",
  primarySoft: "#1A2A40", // soft navy tint backdrop for selection states
  // Status
  emergency: "#FF6259",   // slightly desaturated for dark mode (less retina-burn)
  emergencyDeep: "#C8261D",
  success: "#3DD679",
  warning: "#5AA8FF",
  gold: "#5AA8FF",
  onPrimary: "#0D1A2E",   // very dark navy on bright primary buttons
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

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
  // Cowrywise-style premium dark — pure black base with subtle elevated cards.
  // Refreshed per user reference image (2026-07-06): the previous #121212 was
  // an Android/Material recommendation but felt washed out next to modern
  // fintech apps. Pure black + higher-contrast text now matches the mock.
  bg: "#000000",          // pure black canvas — matches iOS OLED + Cowrywise ref
  bgElevated: "#0B0B0F",  // subtle rise from bg (barely perceptible)
  surface: "#111116",     // cards / sheets / inputs — dark charcoal, not grey
  surfaceAlt: "#17171E",  // hover / secondary surface
  border: "#1F1F27",      // hairline dividers — visible but not distracting
  borderSoft: "#141419",  // whisper-quiet separator
  // High-contrast text for that "premium fintech" feel
  text: "#F5F5F7",        // near-white primary text (bright, crisp)
  textDim: "#8E8E93",     // secondary text (iOS system grey)
  textMuted: "#5A5A63",   // disabled / meta
  // Accent — bright sky blue pops against pure black
  primary: "#5AA8FF",
  primaryDeep: "#3D8AE8",
  primarySoft: "#0F1A2E", // deep navy tint for selection states
  // Status
  emergency: "#FF6259",
  emergencyDeep: "#C8261D",
  success: "#3DD679",
  warning: "#5AA8FF",
  gold: "#5AA8FF",
  onPrimary: "#0A0A0F",   // near-black text on bright primary buttons
  onEmergency: "#FFFFFF",
};

export const LIGHT_GRADIENTS: Gradients = {
  primary: ["#1E3A8A", "#0A2540"] as const,
  emergency: ["#E03B30", "#A8261D"] as const,
  premium: ["#1E3A8A", "#0A2540"] as const,
  surface: ["#FFFFFF", "#F1F4F8"] as const,
};

export const DARK_GRADIENTS: Gradients = {
  primary: ["#5AA8FF", "#0F1A2E"] as const,
  emergency: ["#FF5246", "#A8261D"] as const,
  premium: ["#5AA8FF", "#0F1A2E"] as const,
  surface: ["#0B0B0F", "#000000"] as const,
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

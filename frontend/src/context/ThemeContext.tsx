import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { Platform, useColorScheme } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { colors as colorsObj, gradients as gradientsObj } from "@/src/api";
import { paletteFor, gradientsFor, ThemeMode, Palette, Gradients } from "@/src/theme/palette";

const STORAGE_KEY = "@maxton:theme-mode";

type Ctx = {
  mode: ThemeMode;          // user-chosen mode (light / dark / system)
  resolvedDark: boolean;    // effective: true if dark UI is currently shown
  colors: Palette;
  gradients: Gradients;
  setMode: (m: ThemeMode) => Promise<void>;
};

const ThemeCtx = createContext<Ctx | null>(null);

/**
 * Mutates the live imported `colors`/`gradients` singletons in api.ts so that
 * any `StyleSheet.create({ x: { color: colors.text } })` evaluated AFTER this
 * call sees the new values. Screens that already evaluated their styles keep
 * the previous values — we recover those by reloading the bundle on toggle.
 */
function applyToGlobals(palette: Palette, gradients: Gradients) {
  Object.assign(colorsObj, palette);
  Object.assign(gradientsObj, gradients);
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>("light");
  const [loaded, setLoaded] = useState(false);

  // Load persisted preference once
  useEffect(() => {
    (async () => {
      try {
        const saved = (await AsyncStorage.getItem(STORAGE_KEY)) as ThemeMode | null;
        const resolved: ThemeMode = saved === "dark" || saved === "light" || saved === "system" ? saved : "light";
        const sysDark = systemScheme === "dark";
        applyToGlobals(paletteFor(resolved, sysDark), gradientsFor(resolved, sysDark));
        setModeState(resolved);
      } catch {}
      setLoaded(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recompute when mode or system changes (palette mutation only — actual full UI
  // refresh is triggered by setMode via reload).
  const sysDark = systemScheme === "dark";
  useEffect(() => {
    applyToGlobals(paletteFor(mode, sysDark), gradientsFor(mode, sysDark));
  }, [mode, sysDark]);

  const setMode = useCallback(async (m: ThemeMode) => {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, m);
    } catch {}
    setModeState(m);
    // Hard refresh so every screen's StyleSheet re-evaluates against the new palette.
    if (Platform.OS === "web") {
      setTimeout(() => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (window as any).location.reload();
      }, 80);
    }
    // On native, choice is persisted; the next cold start picks it up. Hot reload
    // happens automatically in dev when files change. We could pull in expo-updates
    // here later for one-tap native reload.
  }, []);

  const resolvedDark = mode === "dark" || (mode === "system" && sysDark);
  const palette = paletteFor(mode, sysDark);
  const gradients = gradientsFor(mode, sysDark);

  if (!loaded) return null;

  return (
    <ThemeCtx.Provider value={{ mode, resolvedDark, colors: palette, gradients, setMode }}>
      {children}
    </ThemeCtx.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeCtx);
  if (!ctx) {
    // Sensible fallback so screens not yet in a provider don't crash
    return {
      mode: "light" as ThemeMode,
      resolvedDark: false,
      colors: colorsObj,
      gradients: gradientsObj,
      setMode: async () => {},
    };
  }
  return ctx;
}

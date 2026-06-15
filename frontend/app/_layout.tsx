import { Slot } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { AuthProvider } from "../src/context/AuthContext";
import { ThemeProvider, useTheme } from "../src/context/ThemeContext";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { initAnalytics, track, FirebaseEvents } from "../src/analytics";

function ThemedShell() {
  const { resolvedDark, colors } = useTheme();
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaProvider>
        <AuthProvider>
          <StatusBar style={resolvedDark ? "light" : "dark"} />
          <Slot />
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

export default function RootLayout() {
  useEffect(() => {
    initAnalytics().then(() => track(FirebaseEvents.APP_OPEN));
  }, []);
  return (
    <ThemeProvider>
      <ThemedShell />
    </ThemeProvider>
  );
}

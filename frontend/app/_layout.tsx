import { Slot } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { AuthProvider } from "../src/context/AuthContext";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { initAnalytics, track, FirebaseEvents } from "../src/analytics";

export default function RootLayout() {
  useEffect(() => {
    initAnalytics().then(() => track(FirebaseEvents.APP_OPEN));
  }, []);
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: "#0A0A0C" }}>
      <SafeAreaProvider>
        <AuthProvider>
          <StatusBar style="light" />
          <Slot />
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

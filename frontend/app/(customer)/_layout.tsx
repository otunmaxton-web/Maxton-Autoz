import { Tabs } from "expo-router";
import { colors } from "@/src/api";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Platform } from "react-native";

export default function CustomerLayout() {
  const insets = useSafeAreaInsets();
  // Lift the tab bar above the Android gesture/3-button nav and iOS home indicator.
  // Minimum bottom padding 12, plus the device's safe-area bottom inset.
  const bottomInset = Math.max(insets.bottom, Platform.OS === "android" ? 12 : 8);
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarStyle: {
        backgroundColor: colors.surface,
        borderTopColor: colors.border,
        height: 60 + bottomInset,
        paddingBottom: bottomInset,
        paddingTop: 8,
      },
      tabBarActiveTintColor: colors.primary,
      tabBarInactiveTintColor: colors.textDim,
      tabBarLabelStyle: { fontSize: 11, fontWeight: "700", letterSpacing: 0.5 },
    }}>
      <Tabs.Screen name="home" options={{ title: "RESCUE" }} />
      <Tabs.Screen name="diagnose" options={{ title: "AI HELP" }} />
      <Tabs.Screen name="history" options={{ title: "HISTORY" }} />
      <Tabs.Screen name="account" options={{ title: "ACCOUNT" }} />
      <Tabs.Screen name="booking" options={{ href: null }} />
      <Tabs.Screen name="tracking" options={{ href: null }} />
      <Tabs.Screen name="vehicles" options={{ href: null }} />
    </Tabs>
  );
}

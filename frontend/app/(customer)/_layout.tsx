import { Tabs } from "expo-router";
import { colors } from "@/src/api";

export default function CustomerLayout() {
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, height: 64, paddingBottom: 8, paddingTop: 8 },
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

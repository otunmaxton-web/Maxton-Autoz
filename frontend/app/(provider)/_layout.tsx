import { Tabs } from "expo-router";
import { colors } from "@/src/api";
export default function ProviderLayout() {
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, height: 64, paddingBottom: 8, paddingTop: 8 },
      tabBarActiveTintColor: colors.warning,
      tabBarInactiveTintColor: colors.textDim,
      tabBarLabelStyle: { fontSize: 11, fontWeight: "700", letterSpacing: 0.5 },
    }}>
      <Tabs.Screen name="jobs" options={{ title: "JOBS" }} />
      <Tabs.Screen name="earnings" options={{ title: "EARNINGS" }} />
      <Tabs.Screen name="account" options={{ title: "ACCOUNT" }} />
      <Tabs.Screen name="verification" options={{ href: null }} />
    </Tabs>
  );
}

import { Tabs } from "expo-router";
import { colors } from "@/src/api";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";

export default function CustomerLayout() {
  const insets = useSafeAreaInsets();
  // Lift the tab bar above the Android gesture/3-button nav and iOS home indicator.
  const bottomInset = Math.max(insets.bottom, Platform.OS === "android" ? 12 : 8);
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarStyle: {
        backgroundColor: colors.surface,
        borderTopColor: colors.border,
        height: 64 + bottomInset,
        paddingBottom: bottomInset,
        paddingTop: 8,
      },
      tabBarActiveTintColor: colors.primary,
      tabBarInactiveTintColor: colors.textDim,
      tabBarLabelStyle: { fontSize: 11, fontWeight: "700", letterSpacing: 0.4, marginTop: 2 },
      tabBarIconStyle: { marginBottom: 0 },
    }}>
      <Tabs.Screen name="home" options={{
        title: "Home",
        tabBarIcon: ({ color, focused }) => (
          <Ionicons name={focused ? "home" : "home-outline"} size={22} color={color} />
        ),
      }} />
      <Tabs.Screen name="diagnose" options={{
        title: "AI Assistant",
        tabBarIcon: ({ color, focused }) => (
          <Ionicons name={focused ? "sparkles" : "sparkles-outline"} size={22} color={color} />
        ),
      }} />
      <Tabs.Screen name="history" options={{
        title: "Bookings",
        tabBarIcon: ({ color, focused }) => (
          <Ionicons name={focused ? "calendar" : "calendar-outline"} size={22} color={color} />
        ),
      }} />
      <Tabs.Screen name="notifications" options={{
        title: "Notifications",
        tabBarIcon: ({ color, focused }) => (
          <Ionicons name={focused ? "notifications" : "notifications-outline"} size={22} color={color} />
        ),
      }} />
      <Tabs.Screen name="account" options={{
        title: "Profile",
        tabBarIcon: ({ color, focused }) => (
          <Ionicons name={focused ? "person" : "person-outline"} size={22} color={color} />
        ),
      }} />
      <Tabs.Screen name="booking" options={{ href: null }} />
      <Tabs.Screen name="tracking" options={{ href: null }} />
      <Tabs.Screen name="vehicles" options={{ href: null }} />
      {/* Phase 2 dynamic catalog routes — keep them out of the tab bar. */}
      <Tabs.Screen name="services/[slug]" options={{ href: null }} />
      <Tabs.Screen name="services/[slug]/[sub]" options={{ href: null }} />
    </Tabs>
  );
}

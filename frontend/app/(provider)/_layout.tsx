import { Tabs } from "expo-router";
import { colors } from "@/src/api";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";

export default function ProviderLayout() {
  const insets = useSafeAreaInsets();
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
      tabBarActiveTintColor: colors.warning,
      tabBarInactiveTintColor: colors.textDim,
      tabBarLabelStyle: { fontSize: 10, fontWeight: "700", letterSpacing: 0.4 },
    }}>
      <Tabs.Screen name="index" options={{
        title: "HOME",
        tabBarIcon: ({ color, size }) => <Ionicons name="home" size={size - 4} color={color} />,
      }} />
      <Tabs.Screen name="jobs" options={{
        title: "JOBS",
        tabBarIcon: ({ color, size }) => <Ionicons name="list" size={size - 4} color={color} />,
      }} />
      <Tabs.Screen name="earnings" options={{
        title: "EARNINGS",
        tabBarIcon: ({ color, size }) => <Ionicons name="trending-up" size={size - 4} color={color} />,
      }} />
      <Tabs.Screen name="wallet" options={{
        title: "WALLET",
        tabBarIcon: ({ color, size }) => <Ionicons name="wallet" size={size - 4} color={color} />,
      }} />
      <Tabs.Screen name="account" options={{
        title: "PROFILE",
        tabBarIcon: ({ color, size }) => <Ionicons name="person" size={size - 4} color={color} />,
      }} />
      <Tabs.Screen name="verification" options={{ href: null }} />
      <Tabs.Screen name="schedule" options={{ href: null }} />
      <Tabs.Screen name="messages" options={{ href: null }} />
      <Tabs.Screen name="settings" options={{ href: null }} />
    </Tabs>
  );
}

import { useEffect } from "react";
import { View, ActivityIndicator, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "../src/context/AuthContext";

export default function Index() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/onboarding");
    } else if (user.role === "admin") {
      router.replace("/admin-console");
    } else if (user.role === "provider" || user.role === "mechanic") {
      // Service Pro → /(provider). If they aren't approved yet, the Pro
      // Home shows a "Become a Maxton Pro" onboarding card as the ONLY
      // interface (application step); once approved they see the full
      // Uber-Driver-style dashboard.
      router.replace("/(provider)");
    } else {
      // Customer role → customer dashboard with 6 service categories,
      // Bookings, Vehicles, Messages, Profile. Customer NEVER sees
      // Earnings / Wallet / Online-Offline — those are Pro-only.
      router.replace("/(customer)/home");
    }
  }, [user, loading, router]);

  return (
    <View style={styles.c} testID="splash-screen">
      <ActivityIndicator size="large" color="#007AFF" />
    </View>
  );
}
const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: "#FFFFFF", justifyContent: "center", alignItems: "center" },
});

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
    } else {
      // Mobile is Pro-first. Every logged-in non-admin user lands on the Pro
      // tab group. Approved mechanics see their live dashboard; everyone else
      // (customers who signed up on mobile, incomplete pros) sees a "Become a
      // Pro" onboarding card that promotes them and unlocks Jobs/Earnings.
      // Customer-only screens are still reachable programmatically for backward
      // compatibility, but they're no longer the default entry.
      router.replace("/(provider)");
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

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
      // Approved mechanic → land on the Pro tab group (Home tab is first).
      router.replace("/(provider)");
    } else {
      // Customer role — always land on the customer home. Customers can
      // opt-in to the Pro dashboard from Profile → "Become a Pro".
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

import { useEffect } from "react";
import { View, ActivityIndicator, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "../src/context/AuthContext";
import { Pro } from "../src/services/website";

export default function Index() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    (async () => {
      if (!user) {
        router.replace("/onboarding");
        return;
      }
      if (user.role === "admin") { router.replace("/admin-console"); return; }
      if (user.role === "provider") { router.replace("/(provider)"); return; }
      if (user.role === "mechanic") { router.replace("/(mechanic)/jobs"); return; }

      // Customer role — but check if they've already started pro onboarding.
      // If they have any onboarding progress OR docs uploaded, land them on
      // the pro dashboard instead of the customer home so they can resume.
      try {
        const me = await Pro.me();
        const step = me.profile?.onboarding_step ?? 0;
        const hasDocs = (me.documents || []).length > 0;
        if (step > 0 || hasDocs || me.pro.status === "approved") {
          router.replace("/(provider)");
          return;
        }
      } catch {
        /* pro API unreachable — fall through to customer */
      }
      router.replace("/(customer)/home");
    })();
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

/**
 * Legacy /admin route — redirects to the new /admin-console.
 *
 * The old screen called the FastAPI /api/admin/stats endpoint (Mongo-backed)
 * which is being deprecated. The new /admin-console hits the Netlify
 * /api/admin/stats endpoint (Postgres-backed) which mirrors the website 1:1.
 */
import { useEffect } from "react";
import { View, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";

export default function LegacyAdminRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/admin-console");
  }, [router]);
  return (
    <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#F8F9FB" }}>
      <ActivityIndicator color="#0A2540" />
    </View>
  );
}

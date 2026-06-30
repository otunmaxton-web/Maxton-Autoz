/**
 * Admin Dashboard (mobile parity with website /admin).
 *
 * Tiles link to each sub-screen. Role enforcement happens here on load:
 * non-admins are bounced to /(customer)/home.
 */
import { useEffect, useState } from "react";
import {
  View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator, Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/src/api";
import { useAuth } from "@/src/context/AuthContext";

const NAVY = "#0F1B3D";

type Tile = {
  key: string;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  route: string;
  emoji: string;
};

const TILES: Tile[] = [
  { key: "services", title: "Services", subtitle: "Catalog & pricing", icon: "construct-outline", route: "/admin-console/services", emoji: "⚙️" },
  { key: "faqs", title: "FAQs", subtitle: "Per-service Q&A", icon: "help-circle-outline", route: "/admin-console/faqs", emoji: "❓" },
  { key: "reviews", title: "Reviews", subtitle: "Approve / reject", icon: "star-outline", route: "/admin-console/reviews", emoji: "⭐" },
  { key: "bookings", title: "Bookings", subtitle: "Status & detail", icon: "calendar-outline", route: "/admin-console/bookings", emoji: "📅" },
  { key: "stats", title: "Stats", subtitle: "Revenue & KPIs", icon: "bar-chart-outline", route: "/admin", emoji: "📊" },
  { key: "providers", title: "Providers", subtitle: "KYC + verification", icon: "people-outline", route: "/admin-verify", emoji: "👔" },
];

export default function AdminDashboard() {
  const router = useRouter();
  const { user } = useAuth();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    // Centralised role gate. user is loaded from AuthContext.
    if (!user) {
      // not signed in; let auth flow handle it
      router.replace("/(auth)/login");
      return;
    }
    const role = String(user.role || "").toLowerCase();
    if (role !== "admin" && role !== "super_admin") {
      Alert.alert("Admin access only", "This area is restricted to administrators.");
      router.replace("/(customer)/home");
      return;
    }
    setChecking(false);
  }, [user, router]);

  if (checking) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID="admin-dashboard">
      <Stack.Screen options={{ headerShown: false }} />

      {/* Hero header */}
      <SafeAreaView edges={["top"]} style={styles.hero}>
        <View style={styles.heroTop}>
          <TouchableOpacity onPress={() => router.replace("/(customer)/home")} style={styles.backBtn} testID="admin-back">
            <Ionicons name="chevron-back" size={22} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.heroTitle}>Admin</Text>
          <View style={{ width: 36 }} />
        </View>
        <View style={styles.heroEyebrowWrap}>
          <View style={styles.heroDot} />
          <Text style={styles.heroEyebrow}>MAXTON CONSOLE</Text>
        </View>
        <Text style={styles.heroBig}>Manage the platform</Text>
        <Text style={styles.heroSub}>Signed in as {user?.email}</Text>
      </SafeAreaView>

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 12 }}>
        <Text style={styles.sectionLabel}>QUICK ACTIONS</Text>
        <View style={styles.grid}>
          {TILES.map((t) => (
            <TouchableOpacity
              key={t.key}
              testID={`admin-tile-${t.key}`}
              activeOpacity={0.8}
              onPress={() => router.push(t.route as any)}
              style={styles.tile}
            >
              <View style={styles.tileIconWrap}>
                <Ionicons name={t.icon} size={22} color={colors.primary} />
              </View>
              <Text style={styles.tileTitle}>{t.title}</Text>
              <Text style={styles.tileSub}>{t.subtitle}</Text>
              <View style={styles.tileFoot}>
                <Text style={styles.tileGo}>Open</Text>
                <Ionicons name="arrow-forward" size={12} color={colors.primary} />
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: NAVY, paddingHorizontal: 22, paddingBottom: 24 },
  heroTop: { flexDirection: "row", alignItems: "center", paddingTop: 4, paddingBottom: 14 },
  backBtn: { width: 36, height: 36, borderRadius: 100, justifyContent: "center", alignItems: "center", backgroundColor: "rgba(255,255,255,0.08)" },
  heroTitle: { flex: 1, color: "#fff", fontSize: 18, fontWeight: "900", textAlign: "center" },
  heroEyebrowWrap: { flexDirection: "row", alignItems: "center", gap: 6 },
  heroDot: { width: 5, height: 5, borderRadius: 5, backgroundColor: "#E0B96A" },
  heroEyebrow: { color: "#E0B96A", fontSize: 10, fontWeight: "900", letterSpacing: 1.6 },
  heroBig: { color: "#fff", fontSize: 28, fontWeight: "900", letterSpacing: -0.6, marginTop: 8 },
  heroSub: { color: "rgba(255,255,255,0.7)", fontSize: 12, marginTop: 4 },

  sectionLabel: { color: colors.textDim, fontSize: 10, fontWeight: "900", letterSpacing: 1.4 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  tile: {
    width: "48%", padding: 16, backgroundColor: colors.surface, borderRadius: 16,
    borderWidth: 1, borderColor: colors.borderSoft, gap: 6,
  },
  tileIconWrap: { width: 40, height: 40, borderRadius: 10, backgroundColor: colors.primarySoft, justifyContent: "center", alignItems: "center" },
  tileTitle: { color: colors.text, fontSize: 15, fontWeight: "900", marginTop: 4 },
  tileSub: { color: colors.textDim, fontSize: 11, lineHeight: 14 },
  tileFoot: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.borderSoft },
  tileGo: { color: colors.primary, fontSize: 11, fontWeight: "900" },
});

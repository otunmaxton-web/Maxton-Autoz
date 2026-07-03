import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Alert, Platform, Linking } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import type { ThemeMode } from "@/src/theme/palette";
import { colors } from "@/src/api";
import { Auth } from "@/src/services/website";

// Prod domain. Keep in sync with EAS builds — this is the URL surfaced under
// "Visit maxtonautoz.com" and used as the fallback website link.
const WEBSITE_URL = "https://maxtonautoz.com";

export default function Account() {
  const { user, signOut } = useAuth();
  const router = useRouter();
  const { mode, setMode } = useTheme();

  const onSwitchTheme = async (next: ThemeMode) => {
    if (next === mode) return;
    await setMode(next);
    if (Platform.OS !== "web") {
      Alert.alert("Theme saved", "The new theme will apply on next app launch.");
    }
  };

  const onDeleteAccount = () => {
    Alert.alert(
      "Delete your account?",
      "This permanently removes your Maxton Autoz account, saved vehicles, and personal info. Past bookings are anonymised for our records. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await Auth.deleteMe();
              Alert.alert("Account deleted", "Your account has been permanently removed.");
              await signOut();
              router.replace("/");
            } catch (e: any) {
              Alert.alert(
                "Could not delete",
                e?.response?.data?.error || e?.message || "Please try again in a moment.",
              );
            }
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.c} testID="account-screen">
      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <View style={styles.profile}>
          <View style={styles.avatar}><Text style={{ color: colors.onPrimary, fontSize: 32, fontWeight: "800" }}>{user?.name?.charAt(0) || "?"}</Text></View>
          <Text style={styles.name}>{user?.name}</Text>
          <Text style={styles.email}>{user?.email}</Text>
          <View style={styles.rolePill}><Text style={styles.roleText}>{user?.role?.toUpperCase()}</Text></View>
        </View>

        {[
          { id: "vehicles", label: "🚗 My Vehicles", path: "/(customer)/vehicles", show: true },
          { id: "history", label: "📋 Service History", path: "/(customer)/history", show: true },
          { id: "max", label: "💬 Chat with Max (24/7 Support)", path: "/max", show: true },
          { id: "diagnose", label: "🤖 AI Mechanic", path: "/(customer)/diagnose", show: true },
          { id: "share", label: "📲 Share App / QR Code", path: "/share", show: true },
          { id: "dashboard", label: "🛡 Admin Console", path: "/admin-console", show: !!user?.is_admin },
        ].filter(it => it.show).map(it => (
          <TouchableOpacity key={it.id} testID={`acct-${it.id}`} style={styles.row} onPress={() => router.push(it.path as any)}>
            <Text style={styles.rowText}>{it.label}</Text>
            <Text style={{ color: colors.textDim }}>›</Text>
          </TouchableOpacity>
        ))}

        {/* ── Theme Preference ──────────────────────── */}
        <Text style={styles.sectionLabel}>APPEARANCE</Text>
        <View style={styles.themeRow}>
          {(["light", "dark", "system"] as const).map(m => {
            const active = mode === m;
            const icon: any = m === "light" ? "sunny" : m === "dark" ? "moon" : "phone-portrait-outline";
            return (
              <TouchableOpacity
                key={m}
                testID={`theme-${m}`}
                onPress={() => onSwitchTheme(m)}
                style={[styles.themeBtn, active && styles.themeBtnActive]}
                activeOpacity={0.7}
              >
                <Ionicons name={icon} size={18} color={active ? colors.onPrimary : colors.text} />
                <Text style={[styles.themeText, active && { color: colors.onPrimary }]}>{m === "system" ? "System" : m === "light" ? "Light" : "Dark"}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <Text style={styles.themeHelp}>
          {mode === "system"
            ? "Follows your phone's Light/Dark setting automatically."
            : mode === "light"
            ? "Always uses light theme, regardless of system."
            : "Always uses dark theme, regardless of system."}
        </Text>

        {/* ── Security / Biometric ─────────────────────── */}

        {/* ── Maxton Premium — hidden on iOS builds until StoreKit IAP
              is integrated (Apple 3.1.1 requires digital subscriptions to
              use in-app purchase). ────────────────────────────────────── */}
        {Platform.OS !== "ios" && (
          <View style={styles.upsellBox}>
            <Text style={styles.upsellTitle}>⭐ Maxton Premium</Text>
            <Text style={styles.upsellSub}>Unlimited rescues, priority dispatch, 20% off all services.</Text>
            <Text style={styles.upsellPrice}>₦4,999/mo</Text>
            <TouchableOpacity testID="subscribe-cta" style={styles.upsellBtn}>
              <Text style={{ color: colors.primary, fontWeight: "900", letterSpacing: 1 }}>UPGRADE</Text>
            </TouchableOpacity>
          </View>
        )}

        <TouchableOpacity testID="logout-btn" style={styles.logout} onPress={async () => { await signOut(); router.replace("/"); }}>
          <Text style={{ color: colors.emergency, fontWeight: "800" }}>SIGN OUT</Text>
        </TouchableOpacity>

        {/* ── Account deletion (Apple 5.1.1(v) requirement) ─────────── */}
        <TouchableOpacity
          testID="delete-account-btn"
          style={styles.deleteAccount}
          onPress={onDeleteAccount}
          accessibilityRole="button"
          accessibilityLabel="Delete my account permanently"
        >
          <Ionicons name="trash-outline" size={16} color={colors.emergency} />
          <Text style={{ color: colors.emergency, fontWeight: "700", fontSize: 13 }}>Delete my account</Text>
        </TouchableOpacity>

        {/* ── Website link ─────────────────────────────── */}
        <TouchableOpacity
          testID="visit-website"
          style={styles.websiteCard}
          onPress={() => Linking.openURL(WEBSITE_URL)}
          activeOpacity={0.85}
        >
          <View style={styles.websiteIcon}>
            <Ionicons name="globe-outline" size={20} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.websiteTitle}>Visit maxtonautoz.com</Text>
            <Text style={styles.websiteSub} numberOfLines={1}>maxtonautoz.com</Text>
          </View>
          <Ionicons name="open-outline" size={18} color={colors.textDim} />
        </TouchableOpacity>
        <Text style={styles.versionText}>Maxton Autoz · v1.0.0</Text>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  profile: { alignItems: "center", marginBottom: 24 },
  avatar: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", marginBottom: 12 },
  name: { color: colors.text, fontSize: 22, fontWeight: "800" },
  email: { color: colors.textDim, fontSize: 14, marginTop: 4 },
  rolePill: { backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 100, borderWidth: 1, borderColor: colors.border, marginTop: 10 },
  roleText: { color: colors.primary, fontSize: 10, fontWeight: "800", letterSpacing: 1.5 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: colors.surface, padding: 16, borderRadius: 12, marginBottom: 8, borderWidth: 1, borderColor: colors.border },
  rowText: { color: colors.text, fontSize: 15, fontWeight: "600" },
  rowSub: { color: colors.textDim, fontSize: 11, marginTop: 2 },
  sectionLabel: { color: colors.textDim, fontSize: 11, fontWeight: "800", letterSpacing: 1.5, marginTop: 18, marginBottom: 8, marginLeft: 4 },
  themeRow: { flexDirection: "row", backgroundColor: colors.surface, borderRadius: 12, padding: 4, borderWidth: 1, borderColor: colors.border, gap: 4, marginBottom: 8 },
  themeBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 10, borderRadius: 9, gap: 6 },
  themeBtnActive: { backgroundColor: colors.primary },
  themeText: { color: colors.text, fontWeight: "700", fontSize: 13 },
  themeHelp: { color: colors.textDim, fontSize: 12, marginTop: 6, marginLeft: 4, marginBottom: 10, lineHeight: 16 },
  upsellBox: { marginTop: 24, padding: 20, borderRadius: 20, backgroundColor: colors.primary, alignItems: "flex-start" },
  upsellTitle: { color: colors.onPrimary, fontSize: 18, fontWeight: "900" },
  upsellSub: { color: "rgba(255,255,255,0.85)", marginTop: 6, fontSize: 13 },
  upsellPrice: { color: colors.onPrimary, fontSize: 28, fontWeight: "900", marginTop: 8 },
  upsellBtn: { backgroundColor: colors.onPrimary, paddingHorizontal: 28, paddingVertical: 12, borderRadius: 100, marginTop: 12 },
  logout: { padding: 16, alignItems: "center", marginTop: 24, borderWidth: 1, borderColor: colors.emergency, borderRadius: 12 },
  deleteAccount: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 12, marginTop: 12, opacity: 0.85 },
  websiteCard: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, padding: 14, borderRadius: 14, marginTop: 16, borderWidth: 1, borderColor: colors.borderSoft },
  websiteIcon: { width: 38, height: 38, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  websiteTitle: { color: colors.text, fontSize: 14, fontWeight: "800" },
  websiteSub: { color: colors.textDim, fontSize: 11, marginTop: 2 },
  versionText: { color: colors.textMuted, fontSize: 11, textAlign: "center", marginTop: 14, letterSpacing: 0.5 },
});

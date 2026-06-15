import { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Alert, Platform } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import type { ThemeMode } from "@/src/theme/palette";
import { colors } from "@/src/api";
import { getBiometricSupport, isBiometricEnabled, disableBiometric, type BiometricSupport } from "@/src/utils/biometric";

export default function Account() {
  const { user, signOut } = useAuth();
  const router = useRouter();
  const { mode, setMode } = useTheme();
  const [bioSupport, setBioSupport] = useState<BiometricSupport>({ available: false, enrolled: false, type: "none", label: "Biometric" });
  const [bioOn, setBioOn] = useState(false);

  useEffect(() => {
    (async () => {
      setBioSupport(await getBiometricSupport());
      setBioOn(await isBiometricEnabled());
    })();
  }, []);

  const onSwitchTheme = async (next: ThemeMode) => {
    if (next === mode) return;
    await setMode(next);
    if (Platform.OS !== "web") {
      Alert.alert("Theme saved", "The new theme will apply on next app launch.");
    }
  };

  const onToggleBio = async () => {
    if (Platform.OS === "web") {
      Alert.alert("Not available on web", `${bioSupport.label || "Biometric"} login works only inside the installed app (EAS build), not on the web preview.`);
      return;
    }
    if (bioOn) {
      await disableBiometric();
      setBioOn(false);
      Alert.alert("Disabled", `${bioSupport.label} sign-in is now off.`);
      return;
    }
    Alert.alert(
      `Enable ${bioSupport.label}`,
      `Next time you open Maxton Autoz, you can sign in with ${bioSupport.label} instead of typing your password. To turn this on, sign out and sign back in once with your email & password — we'll offer to enable it after that.`,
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
          { id: "dashboard", label: "📊 Activity Dashboard", path: "/admin", show: !!user?.is_admin },
        ].filter(it => it.show).map(it => (
          <TouchableOpacity key={it.id} testID={`acct-${it.id}`} style={styles.row} onPress={() => router.push(it.path as any)}>
            <Text style={styles.rowText}>{it.label}</Text>
            <Text style={{ color: colors.textDim }}>›</Text>
          </TouchableOpacity>
        ))}

        {/* ── Theme Preference ──────────────────────── */}
        <Text style={styles.sectionLabel}>THEME PREFERENCE</Text>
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
        <Text style={styles.sectionLabel}>SECURITY</Text>
        <TouchableOpacity testID="bio-toggle" style={styles.row} onPress={onToggleBio} activeOpacity={0.7}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Ionicons name={bioSupport.type === "face" ? "scan-outline" : "finger-print"} size={20} color={colors.primary} />
            <View>
              <Text style={styles.rowText}>{bioSupport.label} sign-in</Text>
              <Text style={styles.rowSub}>
                {Platform.OS === "web"
                  ? "Available on the installed mobile app"
                  : !bioSupport.available
                  ? "Not supported on this device"
                  : !bioSupport.enrolled
                  ? "Enroll a face/fingerprint in device settings first"
                  : bioOn
                  ? "Enabled · tap to disable"
                  : "Tap to enable after next sign-in"}
              </Text>
            </View>
          </View>
          <Text style={{ color: bioOn ? colors.success : colors.textDim, fontWeight: "800", fontSize: 12 }}>{bioOn ? "ON" : "OFF"}</Text>
        </TouchableOpacity>

        <View style={styles.upsellBox}>
          <Text style={styles.upsellTitle}>⭐ Maxton Premium</Text>
          <Text style={styles.upsellSub}>Unlimited rescues, priority dispatch, 20% off all services.</Text>
          <Text style={styles.upsellPrice}>₦4,999/mo</Text>
          <TouchableOpacity testID="subscribe-cta" style={styles.upsellBtn}>
            <Text style={{ color: colors.primary, fontWeight: "900", letterSpacing: 1 }}>UPGRADE</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity testID="logout-btn" style={styles.logout} onPress={async () => { await signOut(); router.replace("/"); }}>
          <Text style={{ color: colors.emergency, fontWeight: "800" }}>SIGN OUT</Text>
        </TouchableOpacity>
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
});

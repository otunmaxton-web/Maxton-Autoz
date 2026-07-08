import { useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Alert, Platform, Linking, Modal, TextInput, KeyboardAvoidingView, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import type { ThemeMode } from "@/src/theme/palette";
import { colors } from "@/src/api";
import { Auth, Mechanics } from "@/src/services/website";

// Prod domain. Keep in sync with EAS builds — this is the URL surfaced under
// "Visit maxtonautoz.com" and used as the fallback website link.
const WEBSITE_URL = "https://maxtonautoz.com";

export default function Account() {
  const { user, signOut, refresh } = useAuth();
  const router = useRouter();
  const { mode, setMode } = useTheme();

  // Delete-account modal state
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [promoting, setPromoting] = useState(false);

  const onSwitchTheme = async (next: ThemeMode) => {
    if (next === mode) return;
    await setMode(next);
    if (Platform.OS !== "web") {
      Alert.alert("Theme saved", "The new theme will apply on next app launch.");
    }
  };

  const openDelete = () => {
    setPassword("");
    setErrMsg(null);
    setDeleteOpen(true);
  };

  const closeDelete = () => {
    if (submitting) return;
    setDeleteOpen(false);
  };

  const onConfirmDelete = async () => {
    setErrMsg(null);
    if (!password) {
      setErrMsg("Please enter your current password to confirm.");
      return;
    }
    setSubmitting(true);
    try {
      await Auth.deleteMe(password);
      setDeleteOpen(false);
      setSubmitting(false);
      if (Platform.OS === "web") {
        window.alert("Your Maxton Autoz account has been permanently deleted.");
      } else {
        Alert.alert("Account deleted", "Your Maxton Autoz account has been permanently deleted.");
      }
      await signOut();
      router.replace("/");
    } catch (e: any) {
      setSubmitting(false);
      const server = e?.response?.data?.error;
      const msg =
        server === "invalid_password"
          ? "That password doesn't match. Please try again."
          : server === "password_required"
            ? "Please enter your current password to confirm."
            : server === "rate_limited"
              ? "Too many attempts. Please wait a few minutes and try again."
              : (e?.response?.data?.error || e?.message || "Please try again in a moment.");
      setErrMsg(msg);
    }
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
          { id: "become-pro", label: promoting ? "💼 Switching…" : "💼 Become a Pro (earn with Maxton)", path: "/(provider)", show: true },
          { id: "share", label: "📲 Share App / QR Code", path: "/share", show: true },
          { id: "dashboard", label: "🛡 Admin Console", path: "/admin-console", show: !!user?.is_admin },
        ].filter(it => it.show).map(it => (
          <TouchableOpacity
            key={it.id}
            testID={`acct-${it.id}`}
            style={styles.row}
            disabled={it.id === "become-pro" && promoting}
            onPress={async () => {
              // "Become a Pro" promotes the current user to role=mechanic on the
              // backend, refreshes the local auth state so /app/index.tsx picks
              // up the new role, then swaps into the (provider) tab group via
              // router.replace() -- fully unmounting the customer surface so
              // the user only ever sees the Pro dashboard from here on.
              if (it.id === "become-pro") {
                if (promoting) return;
                setPromoting(true);
                try {
                  await Mechanics.register({});
                  await refresh();
                  router.replace(it.path as any);
                } catch (e: any) {
                  const msg = e?.response?.data?.error || e?.message || "Could not upgrade to a Pro account. Please try again.";
                  if (Platform.OS === "web") window.alert(msg);
                  else Alert.alert("Become a Pro", msg);
                } finally {
                  setPromoting(false);
                }
              } else {
                router.push(it.path as any);
              }
            }}
          >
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

        <TouchableOpacity testID="logout-btn" style={styles.logout} onPress={async () => { await signOut(); router.replace("/(auth)/login"); }}>
          <Text style={{ color: colors.emergency, fontWeight: "800" }}>SIGN OUT</Text>
        </TouchableOpacity>

        {/* ── Account deletion (Apple 5.1.1(v) + Google Play requirement) ─── */}
        <TouchableOpacity
          testID="delete-account-btn"
          style={styles.deleteAccount}
          onPress={openDelete}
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

      {/* ── Delete confirm modal (cross-platform; unlike Alert.alert this
            renders on web preview too so QA can validate the flow). ──── */}
      <Modal visible={deleteOpen} animationType="fade" transparent onRequestClose={closeDelete}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.modalBackdrop}
        >
          <View style={styles.modalCard} testID="delete-modal">
            <View style={styles.modalIconWrap}>
              <Ionicons name="warning-outline" size={22} color={colors.emergency} />
            </View>
            <Text style={styles.modalTitle}>Delete your account?</Text>
            <Text style={styles.modalBody}>
              This permanently removes your Maxton Autoz account, saved vehicles and personal
              info. Past bookings are anonymised for our records. This cannot be undone.
            </Text>

            <Text style={styles.modalLabel}>CONFIRM YOUR PASSWORD</Text>
            <TextInput
              testID="delete-password"
              value={password}
              onChangeText={setPassword}
              placeholder="Current password"
              placeholderTextColor={colors.textDim}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="current-password"
              style={styles.modalInput}
              editable={!submitting}
            />

            {errMsg ? (
              <Text style={styles.modalError} testID="delete-error">{errMsg}</Text>
            ) : null}

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                testID="delete-cancel"
                onPress={closeDelete}
                style={[styles.modalBtn, styles.modalBtnGhost]}
                disabled={submitting}
              >
                <Text style={styles.modalBtnGhostText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID="delete-confirm"
                onPress={onConfirmDelete}
                style={[styles.modalBtn, styles.modalBtnDanger, (!password || submitting) && { opacity: 0.6 }]}
                disabled={submitting || !password}
              >
                {submitting ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.modalBtnDangerText}>Yes, delete</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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

  // ── Delete modal ────────────────────────────────
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center", padding: 20 },
  modalCard: { width: "100%", maxWidth: 420, backgroundColor: colors.surface, borderRadius: 18, padding: 22, borderWidth: 1, borderColor: colors.border },
  modalIconWrap: { width: 46, height: 46, borderRadius: 14, backgroundColor: "rgba(220,38,38,0.12)", alignItems: "center", justifyContent: "center", marginBottom: 12 },
  modalTitle: { color: colors.text, fontSize: 20, fontWeight: "900" },
  modalBody: { color: colors.textDim, fontSize: 13, marginTop: 8, lineHeight: 19 },
  modalLabel: { color: colors.textDim, fontSize: 10, fontWeight: "800", letterSpacing: 1.4, marginTop: 18, marginBottom: 6 },
  modalInput: { backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: colors.text, fontSize: 15 },
  modalError: { color: colors.emergency, fontSize: 12, marginTop: 10 },
  modalBtnRow: { flexDirection: "row", gap: 10, marginTop: 20 },
  modalBtn: { flex: 1, paddingVertical: 12, borderRadius: 100, alignItems: "center", justifyContent: "center" },
  modalBtnGhost: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  modalBtnGhostText: { color: colors.text, fontWeight: "800", fontSize: 14 },
  modalBtnDanger: { backgroundColor: colors.emergency },
  modalBtnDangerText: { color: "#fff", fontWeight: "800", fontSize: 14 },
});

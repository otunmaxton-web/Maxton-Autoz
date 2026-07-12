import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Platform, Alert, Linking, Modal, KeyboardAvoidingView, TextInput, ActivityIndicator } from "react-native";
import { useState } from "react";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import type { ThemeMode } from "@/src/theme/palette";
import { colors } from "@/src/api";
import { Auth } from "@/src/services/website";

const WEBSITE_URL = "https://www.maxtonautoz.com";

export default function ProviderAccount() {
  const { user, signOut } = useAuth();
  const router = useRouter();
  const { mode, setMode } = useTheme();

  // Delete-account modal state (Apple 5.1.1(v) + Google Play requirement).
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const openDelete = () => { setPassword(""); setErrMsg(null); setDeleteOpen(true); };
  const closeDelete = () => { if (!submitting) setDeleteOpen(false); };
  const onConfirmDelete = async () => {
    setErrMsg(null);
    if (!password) { setErrMsg("Please enter your current password to confirm."); return; }
    setSubmitting(true);
    try {
      await Auth.deleteMe(password);
      setDeleteOpen(false);
      setSubmitting(false);
      const msg = "Your Pro account has been deleted. Financial records are retained for compliance.";
      if (Platform.OS === "web") window.alert(msg); else Alert.alert("Account deleted", msg);
      await signOut();
      router.replace("/");
    } catch (e: any) {
      setSubmitting(false);
      const server = e?.response?.data?.error;
      setErrMsg(
        server === "invalid_password" ? "That password doesn't match. Please try again."
        : server === "password_required" ? "Please enter your current password to confirm."
        : server === "rate_limited" ? "Too many attempts. Please wait a few minutes and try again."
        : (server || e?.message || "Please try again in a moment."),
      );
    }
  };

  const verifStatus = (user as any)?.verification_status || "not_started";
  const statusTone = verifStatus === "approved" ? colors.success : verifStatus === "rejected" ? colors.emergency : colors.primary;
  const statusLabel =
    verifStatus === "approved" ? "Verified" :
    verifStatus === "pending" ? "Under review" :
    verifStatus === "rejected" ? "Rejected" : "Not started";
  const statusSub =
    verifStatus === "approved" ? "Ready to earn — all documents accepted" :
    verifStatus === "pending" ? "Documents are being reviewed by our compliance team" :
    verifStatus === "rejected" ? "Some documents were rejected. Please re-upload." :
    "Upload your driver's license, vehicle papers and insurance to start earning.";

  const onSwitchTheme = async (next: ThemeMode) => {
    if (next === mode) return;
    await setMode(next);
    if (Platform.OS !== "web") {
      Alert.alert("Theme saved", "The new theme will apply on next app launch.");
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID="provider-account">
      {/* Navy hero */}
      <SafeAreaView edges={["top"]} style={styles.hero}>
        <View style={styles.heroTop}>
          <Text style={styles.heroTitle}>Account</Text>
          <TouchableOpacity testID="goto-account-edit" hitSlop={10} style={styles.gearBtn}>
            <Ionicons name="settings-outline" size={18} color="#fff" />
          </TouchableOpacity>
        </View>
        <View style={styles.profileRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarLetter}>{user?.name?.charAt(0)?.toUpperCase() || "?"}</Text>
          </View>
          <View style={{ flex: 1, marginLeft: 14 }}>
            <Text style={styles.name}>{user?.name}</Text>
            <Text style={styles.email}>{user?.email}</Text>
            <View style={styles.proBadgeRow}>
              <View style={[styles.proBadge, { borderColor: "rgba(255,255,255,0.4)" }]}>
                <View style={[styles.proDot, { backgroundColor: statusTone }]} />
                <Text style={styles.proBadgeText}>{statusLabel.toUpperCase()}</Text>
              </View>
              <View style={styles.ratingPill}>
                <Ionicons name="star" size={11} color="#F2B233" />
                <Text style={styles.ratingText}>{user?.rating?.toFixed(1) || "5.0"}</Text>
              </View>
            </View>
          </View>
        </View>
      </SafeAreaView>

      <ScrollView contentContainerStyle={{ paddingTop: 20, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        {/* Verification status card */}
        <View style={styles.outerWrap}>
          <TouchableOpacity testID="goto-verification" onPress={() => router.push("/(provider)/verification")} activeOpacity={0.85} style={[styles.verifCard, { borderColor: statusTone }]}>
            <View style={[styles.verifIcon, { backgroundColor: statusTone === colors.success ? `${colors.success}22` : colors.primarySoft }]}>
              <Ionicons name={verifStatus === "approved" ? "shield-checkmark" : verifStatus === "rejected" ? "warning" : "document-text-outline"} size={22} color={statusTone} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.verifTitle}>Verification & documents</Text>
              <Text style={styles.verifSub} numberOfLines={2}>{statusSub}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        {/* Quick actions */}
        <Text style={styles.sectionTitle}>QUICK ACTIONS</Text>
        <View style={styles.list}>
          <TouchableOpacity testID="goto-earnings" onPress={() => router.push("/(provider)/earnings")} style={[styles.row, styles.rowDivider]} activeOpacity={0.6}>
            <View style={styles.rowIcon}><Ionicons name="wallet-outline" size={20} color={colors.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowText}>Earnings & payouts</Text>
              <Text style={styles.rowSub}>Lifetime, weekly chart, instant cash-out</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity testID="goto-jobs" onPress={() => router.push("/(provider)/jobs")} style={[styles.row, styles.rowDivider]} activeOpacity={0.6}>
            <View style={styles.rowIcon}><Ionicons name="briefcase-outline" size={20} color={colors.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowText}>My jobs</Text>
              <Text style={styles.rowSub}>Incoming, active, completed</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity testID="goto-schedule" onPress={() => router.push("/(provider)/schedule" as any)} style={[styles.row, styles.rowDivider]} activeOpacity={0.6}>
            <View style={styles.rowIcon}><Ionicons name="calendar-outline" size={20} color={colors.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowText}>Schedule</Text>
              <Text style={styles.rowSub}>Weekly hours & blocked dates</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity testID="goto-messages" onPress={() => router.push("/(provider)/messages" as any)} style={[styles.row, styles.rowDivider]} activeOpacity={0.6}>
            <View style={styles.rowIcon}><Ionicons name="chatbubbles-outline" size={20} color={colors.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowText}>Admin messages</Text>
              <Text style={styles.rowSub}>Support & dispatch conversations</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity testID="goto-settings" onPress={() => router.push("/(provider)/settings" as any)} style={[styles.row, styles.rowDivider]} activeOpacity={0.6}>
            <View style={styles.rowIcon}><Ionicons name="settings-outline" size={20} color={colors.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowText}>Settings</Text>
              <Text style={styles.rowSub}>Payout, specialties, notifications</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>
          {user?.is_admin && (
            <TouchableOpacity testID="goto-admin-dashboard" onPress={() => router.push("/admin")} style={styles.row} activeOpacity={0.6}>
              <View style={styles.rowIcon}><Ionicons name="analytics-outline" size={20} color={colors.primary} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowText}>Activity dashboard</Text>
                <Text style={styles.rowSub}>Admin — live KPIs, charts, events</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        {/* Theme preference */}
        <Text style={styles.sectionTitle}>APPEARANCE</Text>
        <View style={styles.outerWrap}>
          <View style={styles.themeRow}>
            {(["light", "dark", "system"] as const).map(m => {
              const active = mode === m;
              const icon: any = m === "light" ? "sunny" : m === "dark" ? "moon" : "phone-portrait-outline";
              return (
                <TouchableOpacity key={m} testID={`theme-${m}`} onPress={() => onSwitchTheme(m)} activeOpacity={0.7}
                  style={[styles.themeBtn, active && styles.themeBtnActive]}>
                  <Ionicons name={icon} size={18} color={active ? colors.onPrimary : colors.text} />
                  <Text style={[styles.themeText, active && { color: colors.onPrimary }]}>{m === "system" ? "System" : m === "light" ? "Light" : "Dark"}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={styles.themeHelp}>
            {mode === "system" ? "Follows your phone's Light/Dark setting automatically." : mode === "light" ? "Always uses light theme." : "Always uses dark theme."}
          </Text>
        </View>

        {/* Sign out */}
        <TouchableOpacity testID="logout-btn" style={styles.logout} onPress={async () => { await signOut(); router.replace("/(auth)/login"); }} activeOpacity={0.7}>
          <Ionicons name="log-out-outline" size={18} color={colors.emergency} />
          <Text style={styles.logoutText}>SIGN OUT</Text>
        </TouchableOpacity>

        {/* Delete account */}
        <TouchableOpacity
          testID="delete-account-btn"
          style={styles.deleteAccount}
          onPress={openDelete}
          accessibilityRole="button"
          accessibilityLabel="Delete my Pro account permanently"
        >
          <Ionicons name="trash-outline" size={16} color={colors.emergency} />
          <Text style={{ color: colors.emergency, fontWeight: "700", fontSize: 13 }}>Delete my account</Text>
        </TouchableOpacity>

        {/* Website */}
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
            <Text style={styles.websiteSub} numberOfLines={1}>www.maxtonautoz.com</Text>
          </View>
          <Ionicons name="open-outline" size={18} color={colors.textDim} />
        </TouchableOpacity>
        <Text style={styles.versionText}>Maxton Autoz · v1.0.0</Text>
      </ScrollView>

      {/* Delete confirm modal */}
      <Modal visible={deleteOpen} animationType="fade" transparent onRequestClose={closeDelete}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.modalBackdrop}>
          <View style={styles.modalCard} testID="delete-modal">
            <View style={styles.modalIconWrap}>
              <Ionicons name="warning-outline" size={22} color={colors.emergency} />
            </View>
            <Text style={styles.modalTitle}>Delete your Pro account?</Text>
            <Text style={styles.modalBody}>
              Your personal data, availability and verification documents will be permanently removed.
              Completed jobs and financial records are retained for compliance. This cannot be undone.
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
            {errMsg ? <Text style={styles.modalError} testID="delete-error">{errMsg}</Text> : null}
            <View style={styles.modalBtnRow}>
              <TouchableOpacity testID="delete-cancel" onPress={closeDelete} style={[styles.modalBtn, styles.modalBtnGhost]} disabled={submitting}>
                <Text style={styles.modalBtnGhostText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID="delete-confirm"
                onPress={onConfirmDelete}
                style={[styles.modalBtn, styles.modalBtnDanger, (!password || submitting) && { opacity: 0.6 }]}
                disabled={submitting || !password}
              >
                {submitting ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.modalBtnDangerText}>Yes, delete</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  // Hero
  hero: { backgroundColor: colors.primary, paddingHorizontal: 20, paddingBottom: 28 },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 4 },
  heroTitle: { color: "#fff", fontSize: 18, fontWeight: "800", letterSpacing: -0.3 },
  gearBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" },
  profileRow: { flexDirection: "row", alignItems: "center", marginTop: 22 },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" },
  avatarLetter: { color: "#fff", fontSize: 26, fontWeight: "900" },
  name: { color: "#fff", fontSize: 20, fontWeight: "800", letterSpacing: -0.3 },
  email: { color: "rgba(255,255,255,0.75)", fontSize: 12, marginTop: 2 },
  proBadgeRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  proBadge: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 100, borderWidth: 1 },
  proDot: { width: 6, height: 6, borderRadius: 3 },
  proBadgeText: { color: "#fff", fontSize: 9, fontWeight: "800", letterSpacing: 0.8 },
  ratingPill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 100, backgroundColor: "rgba(255,255,255,0.18)" },
  ratingText: { color: "#fff", fontSize: 11, fontWeight: "800" },

  outerWrap: { paddingHorizontal: 20 },

  // Verification card
  verifCard: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, padding: 16, borderRadius: 16, borderWidth: 1, gap: 14 },
  verifIcon: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  verifTitle: { color: colors.text, fontSize: 15, fontWeight: "800" },
  verifSub: { color: colors.textDim, fontSize: 12, marginTop: 3, lineHeight: 17 },

  // Section titles + list (matches Home/Booking pattern)
  sectionTitle: { color: colors.textDim, fontSize: 11, fontWeight: "800", letterSpacing: 1.5, marginTop: 22, marginBottom: 8, marginHorizontal: 24 },
  list: { marginHorizontal: 20, backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.borderSoft, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 14, gap: 12 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  rowIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  rowText: { color: colors.text, fontSize: 14, fontWeight: "700" },
  rowSub: { color: colors.textDim, fontSize: 12, marginTop: 2 },

  // Theme switcher
  themeRow: { flexDirection: "row", backgroundColor: colors.surface, borderRadius: 12, padding: 4, borderWidth: 1, borderColor: colors.border, gap: 4 },
  themeBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 10, borderRadius: 9, gap: 6 },
  themeBtnActive: { backgroundColor: colors.primary },
  themeText: { color: colors.text, fontWeight: "700", fontSize: 13 },
  themeHelp: { color: colors.textDim, fontSize: 12, marginTop: 8, lineHeight: 16, marginLeft: 4 },

  logout: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, padding: 16, marginHorizontal: 20, marginTop: 28, borderWidth: 1, borderColor: colors.emergency, borderRadius: 100 },
  logoutText: { color: colors.emergency, fontWeight: "800", letterSpacing: 1, fontSize: 13 },
  deleteAccount: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, padding: 14, marginHorizontal: 20, marginTop: 12 },

  // Delete modal
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center", padding: 24 },
  modalCard: { width: "100%", maxWidth: 420, backgroundColor: colors.surface, borderRadius: 20, padding: 24, borderWidth: 1, borderColor: colors.border },
  modalIconWrap: { width: 46, height: 46, borderRadius: 23, backgroundColor: `${colors.emergency}22`, alignItems: "center", justifyContent: "center", marginBottom: 14 },
  modalTitle: { color: colors.text, fontSize: 19, fontWeight: "800" },
  modalBody: { color: colors.textDim, fontSize: 13, lineHeight: 19, marginTop: 8 },
  modalLabel: { color: colors.textDim, fontSize: 10, fontWeight: "800", letterSpacing: 1.2, marginTop: 18, marginBottom: 6 },
  modalInput: { backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: colors.text, fontSize: 15 },
  modalError: { color: colors.emergency, fontSize: 12, marginTop: 8 },
  modalBtnRow: { flexDirection: "row", gap: 10, marginTop: 20 },
  modalBtn: { flex: 1, height: 48, borderRadius: 100, alignItems: "center", justifyContent: "center" },
  modalBtnGhost: { borderWidth: 1, borderColor: colors.border },
  modalBtnGhostText: { color: colors.text, fontWeight: "700" },
  modalBtnDanger: { backgroundColor: colors.emergency },
  modalBtnDangerText: { color: "#fff", fontWeight: "800" },
  websiteCard: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, padding: 14, borderRadius: 14, marginTop: 16, marginHorizontal: 20, borderWidth: 1, borderColor: colors.borderSoft },
  websiteIcon: { width: 38, height: 38, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  websiteTitle: { color: colors.text, fontSize: 14, fontWeight: "800" },
  websiteSub: { color: colors.textDim, fontSize: 11, marginTop: 2 },
  versionText: { color: colors.textMuted, fontSize: 11, textAlign: "center", marginTop: 14, marginBottom: 6, letterSpacing: 0.5 },
});

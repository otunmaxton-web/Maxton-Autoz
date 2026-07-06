import { useState, useMemo } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, Alert } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { api, colors, gradients } from "@/src/api";
import { Auth } from "@/src/services/website";

export default function ResetPassword() {
  const router = useRouter();
  const params = useLocalSearchParams<{ token?: string }>();
  const token = (params.token || "").toString();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const pwdHasMinLen = password.length >= 8;
  const pwdHasNum = /\d/.test(password);
  const pwdHasLetter = /[a-zA-Z]/.test(password);
  const pwdsMatch = password.length > 0 && password === confirmPassword;

  const strength = useMemo(() => {
    let s = 0;
    if (password.length >= 8) s++;
    if (password.length >= 12) s++;
    if (pwdHasNum) s++;
    if (pwdHasLetter) s++;
    if (/[^a-zA-Z0-9]/.test(password)) s++;
    return s; // 0..5
  }, [password, pwdHasNum, pwdHasLetter]);
  const strengthLabel = ["Too short", "Weak", "Fair", "Good", "Strong", "Excellent"][strength];
  const strengthColor = strength >= 4 ? colors.success : strength >= 3 ? colors.warning : colors.emergency;

  const onSubmit = async () => {
    if (!token) return Alert.alert("Invalid link", "This reset link is missing a token. Please request a new one.");
    if (!pwdHasMinLen) return Alert.alert("Password", "Password must be at least 8 characters");
    if (!pwdHasLetter || !pwdHasNum) return Alert.alert("Password", "Password must include letters and numbers");
    if (!pwdsMatch) return Alert.alert("Password", "Passwords do not match");
    setBusy(true);
    try {
      await Auth.resetPassword(token, password);
      setDone(true);
    } catch (e: any) {
      Alert.alert("Reset failed", e?.response?.data?.detail || "Link may be expired. Request a new one.");
    }
    setBusy(false);
  };

  if (!token) {
    return (
      <SafeAreaView style={styles.c} testID="reset-password-screen">
        <View style={styles.center}>
          <Ionicons name="warning" size={48} color={colors.emergency} />
          <Text style={styles.h1}>Invalid reset link</Text>
          <Text style={styles.sub}>This password reset link is missing or malformed. Please request a new one.</Text>
          <TouchableOpacity onPress={() => router.replace("/(auth)/forgot-password")} style={styles.ctaShadow}>
            <LinearGradient colors={gradients.primary} start={{x:0,y:0}} end={{x:1,y:1}} style={styles.cta}>
              <Text style={styles.ctaText}>REQUEST NEW LINK</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (done) {
    return (
      <SafeAreaView style={styles.c} testID="reset-password-screen">
        <View style={styles.center}>
          <LinearGradient colors={[colors.success, "#1F8E3E"] as const} style={styles.iconCircle}>
            <Ionicons name="checkmark" size={40} color="#fff" />
          </LinearGradient>
          <Text style={styles.h1}>Password updated</Text>
          <Text style={styles.sub}>Your password has been reset successfully. Please sign in with your new password.</Text>
          <TouchableOpacity testID="reset-back-login" onPress={() => router.replace("/(auth)/login")} style={styles.ctaShadow}>
            <LinearGradient colors={gradients.primary} start={{x:0,y:0}} end={{x:1,y:1}} style={styles.cta}>
              <Text style={styles.ctaText}>SIGN IN</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.c} testID="reset-password-screen">
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 24, paddingBottom: 80 }} keyboardShouldPersistTaps="handled">
          <TouchableOpacity onPress={() => router.replace("/(auth)/login")} style={styles.back} hitSlop={10}>
            <Ionicons name="chevron-back" size={26} color="#fff" />
          </TouchableOpacity>

          <View style={styles.iconWrap}>
            <LinearGradient colors={gradients.primary} style={styles.iconCircle}>
              <Ionicons name="key" size={36} color="#fff" />
            </LinearGradient>
          </View>

          <Text style={styles.h1}>Set new password</Text>
          <Text style={styles.sub}>Choose a strong password you haven&apos;t used before.</Text>

          <Text style={styles.label}>NEW PASSWORD</Text>
          <View style={styles.pwdRow}>
            <TextInput testID="reset-password" style={[styles.input, styles.pwdInput]} value={password} onChangeText={setPassword} placeholder="At least 8 characters" placeholderTextColor={colors.textDim} secureTextEntry={!showPwd} autoCapitalize="none" autoFocus />
            <TouchableOpacity onPress={() => setShowPwd(s => !s)} style={styles.eye} hitSlop={10}>
              <Ionicons name={showPwd ? "eye-off" : "eye"} size={20} color={colors.textDim} />
            </TouchableOpacity>
          </View>

          {/* Strength bar */}
          {password.length > 0 && (
            <View style={{ marginTop: 10 }}>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${(strength / 5) * 100}%`, backgroundColor: strengthColor }]} />
              </View>
              <Text style={{ color: strengthColor, fontSize: 12, marginTop: 6, fontWeight: "600" }}>{strengthLabel}</Text>
            </View>
          )}

          <Text style={styles.label}>CONFIRM PASSWORD</Text>
          <View style={styles.pwdRow}>
            <TextInput
              testID="reset-confirm-password"
              style={[styles.input, styles.pwdInput, confirmPassword.length > 0 && !pwdsMatch && { borderColor: colors.emergency }]}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Re-enter password"
              placeholderTextColor={colors.textDim}
              secureTextEntry={!showConfirm}
              autoCapitalize="none"
            />
            <TouchableOpacity onPress={() => setShowConfirm(s => !s)} style={styles.eye} hitSlop={10}>
              <Ionicons name={showConfirm ? "eye-off" : "eye"} size={20} color={colors.textDim} />
            </TouchableOpacity>
          </View>

          {(password.length > 0 || confirmPassword.length > 0) && (
            <View style={styles.rules}>
              <RuleRow ok={pwdHasMinLen} text="At least 8 characters" />
              <RuleRow ok={pwdHasLetter && pwdHasNum} text="Contains letters and numbers" />
              <RuleRow ok={pwdsMatch} text="Passwords match" />
            </View>
          )}

          <TouchableOpacity testID="reset-submit" onPress={onSubmit} disabled={busy} style={styles.ctaShadow}>
            <LinearGradient colors={gradients.primary} start={{x:0,y:0}} end={{x:1,y:1}} style={styles.cta}>
              <Text style={styles.ctaText}>{busy ? "UPDATING..." : "UPDATE PASSWORD"}</Text>
            </LinearGradient>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function RuleRow({ ok, text }: { ok: boolean; text: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", marginTop: 6 }}>
      <Ionicons name={ok ? "checkmark-circle" : "ellipse-outline"} size={14} color={ok ? colors.success : colors.textDim} />
      <Text style={{ color: ok ? colors.success : colors.textDim, marginLeft: 8, fontSize: 12 }}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
  back: { width: 40, height: 40, justifyContent: "center", alignItems: "flex-start" },
  iconWrap: { alignItems: "center", marginTop: 16, marginBottom: 24 },
  iconCircle: { width: 84, height: 84, borderRadius: 42, alignItems: "center", justifyContent: "center", shadowColor: colors.primary, shadowOpacity: 0.4, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 10 },
  h1: { color: colors.text, fontSize: 28, fontWeight: "800", letterSpacing: -0.5, textAlign: "center", marginTop: 16 },
  sub: { color: colors.textDim, fontSize: 15, marginTop: 12, marginBottom: 24, textAlign: "center", lineHeight: 21 },
  label: { color: colors.textDim, fontSize: 11, fontWeight: "700", letterSpacing: 1.2, marginTop: 14, marginBottom: 8 },
  input: { backgroundColor: colors.surface, borderRadius: 12, padding: 14, color: colors.text, borderWidth: 1, borderColor: colors.border, fontSize: 15 },
  pwdRow: { position: "relative" },
  pwdInput: { paddingRight: 46 },
  eye: { position: "absolute", right: 14, top: 14 },
  rules: { marginTop: 12, padding: 12, borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft },
  barTrack: { height: 6, borderRadius: 3, backgroundColor: colors.surface, overflow: "hidden", borderWidth: 1, borderColor: colors.borderSoft },
  barFill: { height: "100%", borderRadius: 3 },
  cta: { height: 56, borderRadius: 100, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
  ctaShadow: { borderRadius: 100, marginTop: 28, alignSelf: "stretch", shadowColor: colors.primary, shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 10 },
  ctaText: { color: colors.onPrimary, fontWeight: "800", fontSize: 15, letterSpacing: 1.2 },
});

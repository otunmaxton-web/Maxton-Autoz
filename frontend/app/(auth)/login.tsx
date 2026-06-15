import { useState, useEffect } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/src/context/AuthContext";
import { colors, gradients } from "@/src/api";
import { LinearGradient } from "expo-linear-gradient";
import { biometricLogin, getBiometricSupport, isBiometricEnabled, enableBiometricForCurrentUser, type BiometricSupport } from "@/src/utils/biometric";

export default function Login() {
  const router = useRouter();
  const { signIn, signInGoogle, signInBiometric } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [role, setRole] = useState<"customer" | "provider">("customer");
  const [busy, setBusy] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [bioSupport, setBioSupport] = useState<BiometricSupport>({ available: false, enrolled: false, type: "none", label: "Biometric" });
  const [bioEnabled, setBioEnabled] = useState(false);

  // Detect biometric capability
  useEffect(() => {
    (async () => {
      if (Platform.OS === "web") return;
      const s = await getBiometricSupport();
      setBioSupport(s);
      const enabled = await isBiometricEnabled();
      setBioEnabled(enabled);
      // Auto-prompt biometric on screen open if previously enabled
      if (enabled && s.available && s.enrolled) {
        setTimeout(() => onBiometric(), 350);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onBiometric = async () => {
    setBusy(true);
    try {
      const u = await signInBiometric();
      router.replace(u.role === "provider" ? "/(provider)/jobs" : "/(customer)/home");
    } catch (e: any) {
      // Silent if cancelled; otherwise show
      const msg = e?.message || "";
      if (msg && !/cancel/i.test(msg)) Alert.alert("Biometric sign-in failed", msg);
    }
    setBusy(false);
  };

  // Handle OAuth redirect (web)
  useEffect(() => {
    if (Platform.OS === "web") {
      const hash = window.location.hash;
      const m = hash.match(/session_id=([^&]+)/);
      if (m) {
        const sid = m[1];
        window.history.replaceState(null, "", window.location.pathname);
        handleGoogleSession(sid);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGoogleSession = async (sid: string) => {
    setBusy(true);
    try {
      const u = await signInGoogle(sid, role);
      router.replace(u.role === "provider" ? "/(provider)/jobs" : "/(customer)/home");
    } catch (e: any) {
      Alert.alert("Google sign-in failed", e?.message || "Try again");
    }
    setBusy(false);
  };

  const onGoogle = async () => {
    const redirectUrl = Platform.OS === "web"
      ? window.location.origin + "/(auth)/login"
      : Linking.createURL("auth");
    const authUrl = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
    if (Platform.OS === "web") {
      window.location.href = authUrl;
      return;
    }
    const res = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl);
    if (res.type === "success" && res.url) {
      const m = res.url.match(/session_id=([^&]+)/);
      if (m) await handleGoogleSession(m[1]);
    }
  };

  const onLogin = async () => {
    const cleanEmail = email.trim().toLowerCase();
    setEmailError("");
    if (!cleanEmail) {
      setEmailError("Email is required");
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
      setEmailError("Enter a valid email address");
      return;
    }
    if (!password) {
      return Alert.alert("Missing password", "Please enter your password");
    }
    setBusy(true);
    try {
      await signIn(cleanEmail, password);
      // Offer to enable biometrics for next time (native only, supported & enrolled, not yet on)
      if (Platform.OS !== "web" && bioSupport.available && bioSupport.enrolled && !bioEnabled) {
        Alert.alert(
          `Enable ${bioSupport.label}?`,
          `Use ${bioSupport.label} to sign in instantly next time. Your password stays encrypted on this device only.`,
          [
            { text: "Not now", style: "cancel", onPress: () => router.replace("/") },
            { text: `Enable ${bioSupport.label}`, onPress: async () => {
                try { await enableBiometricForCurrentUser(cleanEmail, password); } catch {}
                router.replace("/");
              } },
          ],
        );
      } else {
        router.replace("/");
      }
    } catch (e: any) {
      const status = e?.response?.status;
      const detail = e?.response?.data?.detail;
      if (status === 401) {
        Alert.alert(
          "Sign-in failed",
          "The email or password is incorrect.\n\nForgot your password? Tap 'Forgot password?' below.",
          [
            { text: "Try again", style: "cancel" },
            { text: "Reset password", onPress: () => router.push("/(auth)/forgot-password") },
          ],
        );
      } else if (status === 400) {
        Alert.alert("Sign-in failed", detail || "Please check your email and password.");
      } else if (!e?.response) {
        Alert.alert("Network error", "Cannot reach the server. Check your connection and try again.");
      } else {
        Alert.alert("Sign-in failed", detail || "Something went wrong. Try again.");
      }
    }
    setBusy(false);
  };

  return (
    <SafeAreaView style={styles.c} testID="login-screen">
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 24} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 40, paddingBottom: 160 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
          <Text style={styles.brand}>MAXTON <Text style={{ color: colors.primary }}>AUTOZ</Text></Text>
          <Text style={styles.h1}>Welcome back</Text>
          <Text style={styles.sub}>Sign in to request rescue or accept jobs.</Text>

          {/* Biometric quick-unlock — only shown if device supports & user enabled it */}
          {bioEnabled && bioSupport.available && bioSupport.enrolled && (
            <TouchableOpacity testID="bio-unlock" onPress={onBiometric} disabled={busy} style={styles.bioPill} activeOpacity={0.8}>
              <Ionicons name={bioSupport.type === "face" ? "scan-outline" : "finger-print"} size={20} color={colors.primary} />
              <Text style={styles.bioText}>Unlock with {bioSupport.label}</Text>
            </TouchableOpacity>
          )}

          <View style={styles.roleRow}>
            {(["customer", "provider"] as const).map(r => (
              <TouchableOpacity key={r} testID={`role-${r}`} onPress={() => setRole(r)}
                style={[styles.roleBtn, role === r && styles.roleBtnActive]}>
                <Text style={[styles.roleText, role === r && { color: colors.onPrimary }]}>{r === "customer" ? "I need help" : "I'm a Pro"}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>EMAIL</Text>
          <TextInput
            testID="login-email"
            style={[styles.input, !!emailError && { borderColor: colors.emergency }]}
            value={email}
            onChangeText={(t) => { setEmail(t); if (emailError) setEmailError(""); }}
            placeholder="you@example.com"
            placeholderTextColor={colors.textDim}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
          />
          {!!emailError && <Text style={styles.errText}>{emailError}</Text>}

          <Text style={styles.label}>PASSWORD</Text>
          <View style={styles.pwdRow}>
            <TextInput
              testID="login-password"
              style={[styles.input, styles.pwdInput]}
              value={password}
              onChangeText={setPassword}
              placeholder="••••••••"
              placeholderTextColor={colors.textDim}
              secureTextEntry={!showPwd}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="password"
              textContentType="password"
              returnKeyType="done"
              onSubmitEditing={onLogin}
            />
            <TouchableOpacity onPress={() => setShowPwd(s => !s)} style={styles.eye} hitSlop={10} testID="toggle-pwd">
              <Ionicons name={showPwd ? "eye-off" : "eye"} size={20} color={colors.textDim} />
            </TouchableOpacity>
          </View>

          <TouchableOpacity testID="login-submit" onPress={onLogin} disabled={busy} style={styles.ctaShadow}>
            <LinearGradient colors={gradients.primary} start={{x:0,y:0}} end={{x:1,y:1}} style={styles.cta}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.ctaText}>SIGN IN</Text>}
            </LinearGradient>
          </TouchableOpacity>

          <TouchableOpacity testID="goto-forgot" onPress={() => router.push("/(auth)/forgot-password")} style={{ marginTop: 16, alignSelf: "center" }}>
            <Text style={{ color: colors.primary, fontSize: 14, fontWeight: "600" }}>Forgot password?</Text>
          </TouchableOpacity>

          <View style={styles.divider}><Text style={styles.dividerText}>OR</Text></View>

          <TouchableOpacity testID="login-google" style={styles.google} onPress={onGoogle}>
            <Ionicons name="logo-google" size={18} color="#fff" style={{ marginRight: 10 }} />
            <Text style={styles.googleText}>Continue with Google</Text>
          </TouchableOpacity>

          <TouchableOpacity testID="goto-signup" onPress={() => router.push("/(auth)/signup")} style={{ marginTop: 24 }}>
            <Text style={styles.subText}>No account? <Text style={{ color: colors.primary }}>Sign up</Text></Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  brand: { color: colors.text, fontSize: 22, fontWeight: "900", letterSpacing: 1 },
  h1: { color: colors.text, fontSize: 32, fontWeight: "800", marginTop: 24, letterSpacing: -1 },
  sub: { color: colors.textDim, fontSize: 15, marginTop: 8, marginBottom: 28 },
  roleRow: { flexDirection: "row", backgroundColor: colors.surface, borderRadius: 12, padding: 4, marginBottom: 24, borderWidth: 1, borderColor: colors.border },
  roleBtn: { flex: 1, paddingVertical: 12, borderRadius: 8, alignItems: "center" },
  roleBtnActive: { backgroundColor: colors.primary },
  roleText: { color: colors.textDim, fontWeight: "700", fontSize: 13 },
  label: { color: colors.textDim, fontSize: 11, fontWeight: "700", letterSpacing: 1.2, marginTop: 16, marginBottom: 8 },
  input: { backgroundColor: colors.surface, borderRadius: 12, padding: 16, color: colors.text, borderWidth: 1, borderColor: colors.border, fontSize: 16 },
  pwdRow: { position: "relative" },
  pwdInput: { paddingRight: 48 },
  eye: { position: "absolute", right: 14, top: 16 },
  errText: { color: colors.emergency, fontSize: 12, marginTop: 6 },
  cta: { height: 56, borderRadius: 100, alignItems: "center", justifyContent: "center" },
  ctaShadow: { borderRadius: 100, marginTop: 24, shadowColor: colors.primary, shadowOpacity: 0.5, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 10 },
  ctaText: { color: colors.onPrimary, fontWeight: "800", fontSize: 15, letterSpacing: 1.2 },
  divider: { alignItems: "center", marginVertical: 24 },
  dividerText: { color: colors.textDim, fontSize: 12, letterSpacing: 2 },
  google: { flexDirection: "row", height: 56, borderRadius: 100, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  googleText: { color: colors.text, fontWeight: "700", fontSize: 15 },
  bioPill: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, paddingVertical: 14, marginBottom: 16, borderRadius: 100, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.primarySoft },
  bioText: { color: colors.primary, fontWeight: "800", fontSize: 14, letterSpacing: 0.4 },
  subText: { color: colors.textDim, textAlign: "center", fontSize: 14 },
});

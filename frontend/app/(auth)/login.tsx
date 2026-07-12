import { useState, useEffect } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/src/context/AuthContext";
import { colors, gradients } from "@/src/api";
import { LinearGradient } from "expo-linear-gradient";
import { Mechanics } from "@/src/services/website";

export default function Login() {
  const router = useRouter();
  const params = useLocalSearchParams<{ role?: string }>();
  const { signIn, signInGoogle, refresh } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const initialRole: "customer" | "provider" =
    params?.role === "provider" ? "provider" : "customer";
  const [role, setRole] = useState<"customer" | "provider">(initialRole);
  const [busy, setBusy] = useState(false);
  const [emailError, setEmailError] = useState("");

  // Keep the role in sync when the query param changes (e.g. user taps
  // "Continue as Service Pro" then navigates back and taps Customer).
  useEffect(() => {
    if (params?.role === "provider" || params?.role === "customer") {
      setRole(params.role);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params?.role]);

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
      const signedInUser = await signIn(cleanEmail, password);
      // Honor the "I'm a Pro" toggle at login. If the user selected Pro but
      // their backend role isn't already mechanic/admin, promote them to
      // mechanic (idempotent) and refresh /me so /app/index.tsx routes them
      // into the (provider) tab group instead of the customer home.
      //
      // SECURITY: Admin accounts must never be promoted/demoted — a stray
      // click on "I'm a Pro" used to flip admin -> mechanic and lock them
      // out of the admin console. Skip the promote flow entirely for admins.
      const alreadyAdmin = signedInUser?.role === "admin";
      if (role === "provider" && !alreadyAdmin) {
        try {
          await Mechanics.register({});
          await refresh();
        } catch (promoteErr: any) {
          // Non-fatal — fall through to normal routing. Surface the reason so
          // the user knows why they landed on the customer surface.
          // eslint-disable-next-line no-console
          console.warn("[Login] pro promotion failed", promoteErr);
          Alert.alert(
            "Couldn't switch to Pro",
            "Signed in as a customer for now. Try again from Profile → Become a Pro.",
          );
        }
      }
      router.replace("/");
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

          <View style={styles.roleRow}>
            {(["customer", "provider"] as const).map(r => (
              <TouchableOpacity key={r} testID={`role-${r}`} onPress={() => setRole(r)}
                style={[styles.roleBtn, role === r && styles.roleBtnActive]}>
                <Text style={[styles.roleText, role === r && { color: colors.onPrimary }]}>{r === "customer" ? "Customer" : "I'm a Pro"}</Text>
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
  subText: { color: colors.textDim, textAlign: "center", fontSize: 14 },
});

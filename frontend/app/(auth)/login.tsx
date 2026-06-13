import { useState, useEffect } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@/src/context/AuthContext";
import { colors, gradients } from "@/src/api";
import { LinearGradient } from "expo-linear-gradient";

export default function Login() {
  const router = useRouter();
  const { signIn, signInGoogle } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"customer" | "provider">("customer");
  const [busy, setBusy] = useState(false);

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
    if (!email || !password) return Alert.alert("Missing", "Enter email & password");
    setBusy(true);
    try {
      await signIn(email, password);
      router.replace("/");
    } catch (e: any) {
      Alert.alert("Login failed", e?.response?.data?.detail || "Invalid credentials");
    }
    setBusy(false);
  };

  return (
    <SafeAreaView style={styles.c} testID="login-screen">
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 40 }} keyboardShouldPersistTaps="handled">
          <Text style={styles.brand}>MAXTON <Text style={{ color: colors.primary }}>AUTOZ</Text></Text>
          <Text style={styles.h1}>Welcome back</Text>
          <Text style={styles.sub}>Sign in to request rescue or accept jobs.</Text>

          <View style={styles.roleRow}>
            {(["customer", "provider"] as const).map(r => (
              <TouchableOpacity key={r} testID={`role-${r}`} onPress={() => setRole(r)}
                style={[styles.roleBtn, role === r && styles.roleBtnActive]}>
                <Text style={[styles.roleText, role === r && { color: "#fff" }]}>{r === "customer" ? "I need help" : "I'm a Pro"}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>EMAIL</Text>
          <TextInput testID="login-email" style={styles.input} value={email} onChangeText={setEmail}
            placeholder="you@example.com" placeholderTextColor={colors.textDim} autoCapitalize="none" keyboardType="email-address" />
          <Text style={styles.label}>PASSWORD</Text>
          <TextInput testID="login-password" style={styles.input} value={password} onChangeText={setPassword}
            placeholder="••••••••" placeholderTextColor={colors.textDim} secureTextEntry />

          <TouchableOpacity testID="login-submit" onPress={onLogin} disabled={busy} style={styles.ctaShadow}>
            <LinearGradient colors={gradients.primary} start={{x:0,y:0}} end={{x:1,y:1}} style={styles.cta}>
              <Text style={styles.ctaText}>{busy ? "..." : "SIGN IN"}</Text>
            </LinearGradient>
          </TouchableOpacity>

          <TouchableOpacity testID="goto-forgot" onPress={() => router.push("/(auth)/forgot-password")} style={{ marginTop: 16, alignSelf: "center" }}>
            <Text style={{ color: colors.primary, fontSize: 14, fontWeight: "600" }}>Forgot password?</Text>
          </TouchableOpacity>

          <View style={styles.divider}><Text style={styles.dividerText}>OR</Text></View>

          <TouchableOpacity testID="login-google" style={styles.google} onPress={onGoogle}>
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
  brand: { color: "#fff", fontSize: 22, fontWeight: "900", letterSpacing: 1 },
  h1: { color: "#fff", fontSize: 32, fontWeight: "800", marginTop: 24, letterSpacing: -1 },
  sub: { color: colors.textDim, fontSize: 15, marginTop: 8, marginBottom: 28 },
  roleRow: { flexDirection: "row", backgroundColor: colors.surface, borderRadius: 12, padding: 4, marginBottom: 24, borderWidth: 1, borderColor: colors.border },
  roleBtn: { flex: 1, paddingVertical: 12, borderRadius: 8, alignItems: "center" },
  roleBtnActive: { backgroundColor: colors.primary },
  roleText: { color: colors.textDim, fontWeight: "700", fontSize: 13 },
  label: { color: colors.textDim, fontSize: 11, fontWeight: "700", letterSpacing: 1.2, marginTop: 16, marginBottom: 8 },
  input: { backgroundColor: colors.surface, borderRadius: 12, padding: 16, color: "#fff", borderWidth: 1, borderColor: colors.border, fontSize: 16 },
  cta: { height: 56, borderRadius: 100, alignItems: "center", justifyContent: "center" },
  ctaShadow: { borderRadius: 100, marginTop: 24, shadowColor: colors.primary, shadowOpacity: 0.5, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 10 },
  ctaText: { color: "#fff", fontWeight: "800", fontSize: 15, letterSpacing: 1.2 },
  divider: { alignItems: "center", marginVertical: 24 },
  dividerText: { color: colors.textDim, fontSize: 12, letterSpacing: 2 },
  google: { height: 56, borderRadius: 100, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  googleText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  subText: { color: colors.textDim, textAlign: "center", fontSize: 14 },
});

import { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, Alert } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { api, colors, gradients } from "@/src/api";
import { Auth } from "@/src/services/website";

export default function ForgotPassword() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const onSubmit = async () => {
    const trimmed = email.trim();
    if (!trimmed || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmed)) {
      return Alert.alert("Invalid email", "Please enter a valid email address");
    }
    setBusy(true);
    try {
      await Auth.forgotPassword(trimmed);
      setSent(true);
    } catch (e: any) {
      Alert.alert("Error", e?.response?.data?.detail || "Could not send reset link. Try again.");
    }
    setBusy(false);
  };

  return (
    <SafeAreaView style={styles.c} testID="forgot-password-screen">
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 24 }} keyboardShouldPersistTaps="handled">
          <TouchableOpacity onPress={() => router.back()} style={styles.back} hitSlop={10}>
            <Ionicons name="chevron-back" size={26} color="#fff" />
          </TouchableOpacity>

          <View style={styles.iconWrap}>
            <LinearGradient colors={gradients.primary} style={styles.iconCircle}>
              <Ionicons name={sent ? "mail" : "lock-closed"} size={36} color="#fff" />
            </LinearGradient>
          </View>

          {!sent ? (
            <>
              <Text style={styles.h1}>Forgot password?</Text>
              <Text style={styles.sub}>Enter the email on your account and we&apos;ll send you a secure link to reset your password. The link expires in 15 minutes.</Text>

              <Text style={styles.label}>EMAIL</Text>
              <TextInput
                testID="forgot-email"
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                placeholderTextColor={colors.textDim}
                autoCapitalize="none"
                keyboardType="email-address"
                autoFocus
              />

              <TouchableOpacity testID="forgot-submit" onPress={onSubmit} disabled={busy} style={styles.ctaShadow}>
                <LinearGradient colors={gradients.primary} start={{x:0,y:0}} end={{x:1,y:1}} style={styles.cta}>
                  <Text style={styles.ctaText}>{busy ? "SENDING..." : "SEND RESET LINK"}</Text>
                </LinearGradient>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text style={styles.h1}>Check your email</Text>
              <Text style={styles.sub}>
                If an account exists for <Text style={{ color: colors.text, fontWeight: "700" }}>{email}</Text>, we&apos;ve sent a password reset link. It expires in 15 minutes.
              </Text>
              <View style={styles.tipBox}>
                <Ionicons name="information-circle" size={18} color={colors.warning} />
                <Text style={styles.tipText}>Didn&apos;t get it? Check spam, or tap below to resend.</Text>
              </View>
              <TouchableOpacity testID="forgot-resend" onPress={() => { setSent(false); setBusy(false); }} style={styles.secondary}>
                <Text style={styles.secondaryText}>Try another email</Text>
              </TouchableOpacity>
            </>
          )}

          <TouchableOpacity testID="forgot-back-login" onPress={() => router.replace("/(auth)/login")} style={{ marginTop: 28 }}>
            <Text style={styles.subText}>Remembered it? <Text style={{ color: colors.primary }}>Back to sign in</Text></Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  back: { width: 40, height: 40, justifyContent: "center", alignItems: "flex-start" },
  iconWrap: { alignItems: "center", marginTop: 16, marginBottom: 24 },
  iconCircle: { width: 84, height: 84, borderRadius: 42, alignItems: "center", justifyContent: "center", shadowColor: colors.primary, shadowOpacity: 0.4, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 10 },
  h1: { color: colors.text, fontSize: 28, fontWeight: "800", letterSpacing: -0.5, textAlign: "center" },
  sub: { color: colors.textDim, fontSize: 15, marginTop: 12, marginBottom: 28, textAlign: "center", lineHeight: 21 },
  label: { color: colors.textDim, fontSize: 11, fontWeight: "700", letterSpacing: 1.2, marginTop: 4, marginBottom: 8 },
  input: { backgroundColor: colors.surface, borderRadius: 12, padding: 16, color: colors.text, borderWidth: 1, borderColor: colors.border, fontSize: 16 },
  cta: { height: 56, borderRadius: 100, alignItems: "center", justifyContent: "center" },
  ctaShadow: { borderRadius: 100, marginTop: 24, shadowColor: colors.primary, shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 10 },
  ctaText: { color: colors.onPrimary, fontWeight: "800", fontSize: 15, letterSpacing: 1.2 },
  secondary: { height: 52, borderRadius: 100, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center", marginTop: 8, backgroundColor: colors.surface },
  secondaryText: { color: colors.text, fontWeight: "700", fontSize: 14 },
  subText: { color: colors.textDim, textAlign: "center", fontSize: 14 },
  tipBox: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, padding: 14, borderRadius: 12, marginBottom: 16, borderWidth: 1, borderColor: colors.borderSoft, gap: 10 },
  tipText: { color: colors.textDim, fontSize: 13, flex: 1, lineHeight: 18 },
});

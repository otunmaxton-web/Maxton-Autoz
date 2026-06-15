import { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/src/context/AuthContext";
import { colors, gradients, api } from "@/src/api";

export default function Signup() {
  const router = useRouter();
  const { signUp } = useAuth();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [role, setRole] = useState<"customer" | "provider">("customer");
  const [busy, setBusy] = useState(false);
  const [otpStep, setOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [devOtp, setDevOtp] = useState<string>("");

  // Derived full name (saved to backend)
  const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();

  // ---- Live password validation ----
  const pwdHasMinLen = password.length >= 8;
  const pwdHasNum = /\d/.test(password);
  const pwdHasLetter = /[a-zA-Z]/.test(password);
  const pwdsMatch = password.length > 0 && password === confirmPassword;

  // ---- Live email + Nigerian phone validation ----
  const emailValid = email.length === 0 || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
  // Strip spaces/dashes/parens — accept +234XXXXXXXXXX (10 digits after +234) or 0XXXXXXXXXX (11 digits total)
  const phoneDigits = phone.replace(/[\s\-()]/g, "");
  const phoneValid =
    phone.length === 0 ||
    /^\+234[789]\d{9}$/.test(phoneDigits) ||
    /^0[789]\d{9}$/.test(phoneDigits);
  const normalizedPhone = phoneDigits.startsWith("+234")
    ? phoneDigits
    : phoneDigits.startsWith("0")
    ? "+234" + phoneDigits.slice(1)
    : phoneDigits;

  const validatePasswords = (): string | null => {
    if (!password || !confirmPassword) return "Please enter and confirm your password";
    if (!pwdHasMinLen) return "Password must be at least 8 characters";
    if (!pwdHasNum || !pwdHasLetter) return "Password must include letters and numbers";
    if (password !== confirmPassword) return "Passwords do not match";
    return null;
  };

  const validateEmailPhone = (): string | null => {
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return "Please enter a valid email address";
    if (phone && !phoneValid) return "Phone must be a valid Nigerian number (e.g. +234 803 000 0000 or 0803 000 0000)";
    return null;
  };

  const sendOtp = async () => {
    if (!phone || phone.length < 7) return Alert.alert("Phone required", "Enter your phone first");
    setBusy(true);
    try {
      const r = await api.post("/auth/send-otp", { phone });
      setDevOtp(r.data.dev_code || "");
      setOtpStep(true);
      Alert.alert("Code sent", r.data.dev_code ? `DEV mode: code is ${r.data.dev_code}` : "Check your phone for the 6-digit code");
    } catch (e: any) {
      Alert.alert("Error", e?.response?.data?.detail || "Failed to send code");
    }
    setBusy(false);
  };

  const verifyAndSignup = async () => {
    if (!firstName.trim() || !lastName.trim()) return Alert.alert("Missing", "Please enter your first and last name");
    const cleanEmail = email.trim().toLowerCase();
    const epErr = validateEmailPhone();
    if (epErr) return Alert.alert("Check your details", epErr);
    const err = validatePasswords();
    if (err) return Alert.alert("Password", err);
    setBusy(true);
    try {
      if (normalizedPhone && otpCode) {
        await api.post("/auth/verify-otp", { phone: normalizedPhone, code: otpCode });
      }
      await signUp({ email: cleanEmail, password, name: fullName, phone: normalizedPhone, role });
      router.replace("/");
    } catch (e: any) {
      Alert.alert("Signup failed", e?.response?.data?.detail || "Try again");
    }
    setBusy(false);
  };

  const onSignup = async () => {
    if (!firstName.trim() || !lastName.trim()) return Alert.alert("Missing", "Please enter your first and last name");
    const cleanEmail = email.trim().toLowerCase();
    const epErr = validateEmailPhone();
    if (epErr) return Alert.alert("Check your details", epErr);
    const err = validatePasswords();
    if (err) return Alert.alert("Password", err);
    if (phone && !otpStep) {
      await sendOtp();
      return;
    }
    if (otpStep) {
      await verifyAndSignup();
      return;
    }
    // No phone provided — proceed without OTP
    setBusy(true);
    try {
      await signUp({ email: cleanEmail, password, name: fullName, phone: normalizedPhone, role });
      router.replace("/");
    } catch (e: any) {
      Alert.alert("Signup failed", e?.response?.data?.detail || "Try again");
    }
    setBusy(false);
  };

  return (
    <SafeAreaView style={styles.c} testID="signup-screen">
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 24} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 40, paddingBottom: 160 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
          <Text style={styles.h1}>Create your account</Text>
          <Text style={styles.sub}>Join Maxton Autoz in 30 seconds.</Text>

          <View style={styles.roleRow}>
            {(["customer", "provider"] as const).map(r => (
              <TouchableOpacity key={r} testID={`signup-role-${r}`} onPress={() => setRole(r)}
                style={[styles.roleBtn, role === r && styles.roleBtnActive]}>
                <Text style={[styles.roleText, role === r && { color: colors.onPrimary }]}>{r === "customer" ? "Customer" : "Service Pro"}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.nameRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>FIRST NAME</Text>
              <TextInput
                testID="signup-first-name"
                style={styles.input}
                value={firstName}
                onChangeText={setFirstName}
                placeholder="Alex"
                placeholderTextColor={colors.textDim}
                autoCapitalize="words"
                autoComplete="given-name"
                textContentType="givenName"
                returnKeyType="next"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>LAST NAME</Text>
              <TextInput
                testID="signup-last-name"
                style={styles.input}
                value={lastName}
                onChangeText={setLastName}
                placeholder="Driver"
                placeholderTextColor={colors.textDim}
                autoCapitalize="words"
                autoComplete="family-name"
                textContentType="familyName"
                returnKeyType="next"
              />
            </View>
          </View>
          <Text style={styles.label}>EMAIL</Text>
          <TextInput
            testID="signup-email"
            style={[styles.input, email.length > 0 && !emailValid && { borderColor: colors.emergency }]}
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor={colors.textDim}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            autoComplete="email"
            textContentType="emailAddress"
          />
          {email.length > 0 && !emailValid && (
            <Text style={styles.errText}>Invalid email format — must look like name@domain.com</Text>
          )}

          <Text style={styles.label}>PHONE (Nigerian, optional)</Text>
          <TextInput
            testID="signup-phone"
            style={[styles.input, phone.length > 0 && !phoneValid && { borderColor: colors.emergency }]}
            value={phone}
            onChangeText={setPhone}
            placeholder="+234 803 000 0000  or  0803 000 0000"
            placeholderTextColor={colors.textDim}
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
          />
          {phone.length > 0 && !phoneValid && (
            <Text style={styles.errText}>Must be a valid Nigerian number — starts with +234 7/8/9 or 07/08/09</Text>
          )}
          {phone.length > 0 && phoneValid && phone !== normalizedPhone && (
            <Text style={styles.hintText}>Will be saved as {normalizedPhone}</Text>
          )}
          <Text style={styles.label}>PASSWORD</Text>
          <View style={styles.pwdRow}>
            <TextInput testID="signup-password" style={[styles.input, styles.pwdInput]} value={password} onChangeText={setPassword} placeholder="At least 8 characters" placeholderTextColor={colors.textDim} secureTextEntry={!showPwd} autoCapitalize="none" />
            <TouchableOpacity onPress={() => setShowPwd(s => !s)} style={styles.eye} hitSlop={10}>
              <Ionicons name={showPwd ? "eye-off" : "eye"} size={20} color={colors.textDim} />
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>CONFIRM PASSWORD</Text>
          <View style={styles.pwdRow}>
            <TextInput
              testID="signup-confirm-password"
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

          {/* Password rules checklist */}
          {(password.length > 0 || confirmPassword.length > 0) && (
            <View style={styles.rules}>
              <RuleRow ok={pwdHasMinLen} text="At least 8 characters" />
              <RuleRow ok={pwdHasLetter && pwdHasNum} text="Contains letters and numbers" />
              <RuleRow ok={pwdsMatch} text="Passwords match" />
            </View>
          )}

          <TouchableOpacity testID="signup-submit" onPress={onSignup} disabled={busy} style={styles.ctaShadow}>
            <LinearGradient colors={gradients.primary} start={{x:0,y:0}} end={{x:1,y:1}} style={styles.cta}>
              <Text style={styles.ctaText}>
                {busy ? "..." : otpStep ? "VERIFY & CREATE ACCOUNT" : phone ? "SEND CODE" : "CREATE ACCOUNT"}
              </Text>
            </LinearGradient>
          </TouchableOpacity>

          {otpStep && (
            <View style={{ marginTop: 16 }}>
              <Text style={styles.label}>OTP CODE {devOtp ? `(dev: ${devOtp})` : ""}</Text>
              <TextInput
                testID="signup-otp"
                style={styles.input}
                value={otpCode}
                onChangeText={setOtpCode}
                placeholder="6-digit code"
                placeholderTextColor={colors.textDim}
                keyboardType="number-pad"
                maxLength={6}
              />
              <TouchableOpacity testID="resend-otp" onPress={sendOtp} style={{ marginTop: 8 }}>
                <Text style={{ color: colors.primary, fontSize: 13, textAlign: "center" }}>Resend code</Text>
              </TouchableOpacity>
            </View>
          )}

          <TouchableOpacity testID="goto-login" onPress={() => router.replace("/(auth)/login")} style={{ marginTop: 20 }}>
            <Text style={styles.subText}>Already have an account? <Text style={{ color: colors.primary }}>Sign in</Text></Text>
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
  h1: { color: colors.text, fontSize: 30, fontWeight: "800", letterSpacing: -1 },
  sub: { color: colors.textDim, fontSize: 15, marginTop: 8, marginBottom: 24 },
  roleRow: { flexDirection: "row", backgroundColor: colors.surface, borderRadius: 12, padding: 4, marginBottom: 16, borderWidth: 1, borderColor: colors.border },
  roleBtn: { flex: 1, paddingVertical: 12, borderRadius: 8, alignItems: "center" },
  roleBtnActive: { backgroundColor: colors.primary },
  roleText: { color: colors.textDim, fontWeight: "700", fontSize: 13 },
  nameRow: { flexDirection: "row", gap: 12 },
  label: { color: colors.textDim, fontSize: 11, fontWeight: "700", letterSpacing: 1.2, marginTop: 14, marginBottom: 6 },
  input: { backgroundColor: colors.surface, borderRadius: 12, padding: 14, color: colors.text, borderWidth: 1, borderColor: colors.border, fontSize: 15 },
  errText: { color: colors.emergency, fontSize: 12, marginTop: 6, fontWeight: "600" },
  hintText: { color: colors.success, fontSize: 12, marginTop: 6, fontWeight: "600" },
  pwdRow: { position: "relative" },
  pwdInput: { paddingRight: 46 },
  eye: { position: "absolute", right: 14, top: 14 },
  rules: { marginTop: 10, padding: 12, borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft },
  cta: { height: 56, borderRadius: 100, alignItems: "center", justifyContent: "center" },
  ctaShadow: { borderRadius: 100, marginTop: 28, shadowColor: colors.primary, shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 10 },
  ctaText: { color: colors.onPrimary, fontWeight: "800", fontSize: 15, letterSpacing: 1.2 },
  subText: { color: colors.textDim, textAlign: "center", fontSize: 14 },
});

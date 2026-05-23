import { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@/src/context/AuthContext";
import { colors } from "@/src/api";

export default function Signup() {
  const router = useRouter();
  const { signUp } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"customer" | "provider">("customer");
  const [busy, setBusy] = useState(false);

  const onSignup = async () => {
    if (!email || !password || !name) return Alert.alert("Missing", "Fill all fields");
    setBusy(true);
    try {
      await signUp({ email, password, name, phone, role });
      router.replace("/");
    } catch (e: any) {
      Alert.alert("Signup failed", e?.response?.data?.detail || "Try again");
    }
    setBusy(false);
  };

  return (
    <SafeAreaView style={styles.c} testID="signup-screen">
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 40 }} keyboardShouldPersistTaps="handled">
          <Text style={styles.h1}>Create your account</Text>
          <Text style={styles.sub}>Join Maxton Autoz in 30 seconds.</Text>

          <View style={styles.roleRow}>
            {(["customer", "provider"] as const).map(r => (
              <TouchableOpacity key={r} testID={`signup-role-${r}`} onPress={() => setRole(r)}
                style={[styles.roleBtn, role === r && styles.roleBtnActive]}>
                <Text style={[styles.roleText, role === r && { color: "#fff" }]}>{r === "customer" ? "Customer" : "Service Pro"}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>FULL NAME</Text>
          <TextInput testID="signup-name" style={styles.input} value={name} onChangeText={setName} placeholder="Alex Driver" placeholderTextColor={colors.textDim} />
          <Text style={styles.label}>EMAIL</Text>
          <TextInput testID="signup-email" style={styles.input} value={email} onChangeText={setEmail} placeholder="you@example.com" placeholderTextColor={colors.textDim} autoCapitalize="none" keyboardType="email-address" />
          <Text style={styles.label}>PHONE</Text>
          <TextInput testID="signup-phone" style={styles.input} value={phone} onChangeText={setPhone} placeholder="+234 803 000 0000" placeholderTextColor={colors.textDim} keyboardType="phone-pad" />
          <Text style={styles.label}>PASSWORD</Text>
          <TextInput testID="signup-password" style={styles.input} value={password} onChangeText={setPassword} placeholder="At least 6 characters" placeholderTextColor={colors.textDim} secureTextEntry />

          <TouchableOpacity testID="signup-submit" style={styles.cta} onPress={onSignup} disabled={busy}>
            <Text style={styles.ctaText}>{busy ? "..." : "CREATE ACCOUNT"}</Text>
          </TouchableOpacity>

          <TouchableOpacity testID="goto-login" onPress={() => router.replace("/(auth)/login")} style={{ marginTop: 20 }}>
            <Text style={styles.subText}>Already have an account? <Text style={{ color: colors.primary }}>Sign in</Text></Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  h1: { color: "#fff", fontSize: 30, fontWeight: "800", letterSpacing: -1 },
  sub: { color: colors.textDim, fontSize: 15, marginTop: 8, marginBottom: 24 },
  roleRow: { flexDirection: "row", backgroundColor: colors.surface, borderRadius: 12, padding: 4, marginBottom: 16, borderWidth: 1, borderColor: colors.border },
  roleBtn: { flex: 1, paddingVertical: 12, borderRadius: 8, alignItems: "center" },
  roleBtnActive: { backgroundColor: colors.primary },
  roleText: { color: colors.textDim, fontWeight: "700", fontSize: 13 },
  label: { color: colors.textDim, fontSize: 11, fontWeight: "700", letterSpacing: 1.2, marginTop: 14, marginBottom: 6 },
  input: { backgroundColor: colors.surface, borderRadius: 12, padding: 14, color: "#fff", borderWidth: 1, borderColor: colors.border, fontSize: 15 },
  cta: { backgroundColor: colors.primary, height: 56, borderRadius: 100, alignItems: "center", justifyContent: "center", marginTop: 28 },
  ctaText: { color: "#fff", fontWeight: "800", fontSize: 15, letterSpacing: 1.2 },
  subText: { color: colors.textDim, textAlign: "center", fontSize: 14 },
});

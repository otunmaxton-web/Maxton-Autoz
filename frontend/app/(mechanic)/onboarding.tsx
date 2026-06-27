import { useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert,
  ActivityIndicator, KeyboardAvoidingView, Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/src/api";
import { Mechanics } from "@/src/services/website";

const SPECIALTIES = [
  "mechanic", "towing", "battery", "lockout", "tire", "roadside", "inspection",
];

export default function MechanicOnboarding() {
  const router = useRouter();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [licenseNumber, setLicenseNumber] = useState("");
  const [insurancePolicy, setInsurancePolicy] = useState("");
  const [busy, setBusy] = useState(false);

  const toggle = (slug: string) => {
    setPicked((cur) => {
      const next = new Set(cur);
      if (next.has(slug)) next.delete(slug); else next.add(slug);
      return next;
    });
  };

  const submit = async () => {
    if (picked.size === 0) {
      Alert.alert("Pick at least one specialty", "Choose the categories you can service.");
      return;
    }
    setBusy(true);
    try {
      await Mechanics.register({
        specialties: Array.from(picked),
        docs: {
          ...(licenseNumber.trim() ? { license_number: licenseNumber.trim() } : {}),
          ...(insurancePolicy.trim() ? { insurance_policy: insurancePolicy.trim() } : {}),
        },
      });
      router.replace("/(mechanic)/jobs");
    } catch (e: any) {
      Alert.alert("Submission failed", e?.response?.data?.error || e?.message || "Try again");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID="mechanic-onboarding">
      <SafeAreaView edges={["top"]} style={styles.hero}>
        <Text style={styles.heroTitle}>Become a Maxton mechanic</Text>
        <Text style={styles.heroSub}>Tell us what you can service. Our ops team reviews every application.</Text>
      </SafeAreaView>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <Text style={styles.label}>SPECIALTIES</Text>
          <View style={styles.chips}>
            {SPECIALTIES.map((s) => {
              const on = picked.has(s);
              return (
                <TouchableOpacity
                  key={s}
                  testID={`specialty-${s}`}
                  onPress={() => toggle(s)}
                  style={[styles.chip, on && styles.chipOn]}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{s.toUpperCase()}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.label}>LICENSE NUMBER (OPTIONAL)</Text>
          <TextInput
            testID="license-input"
            value={licenseNumber}
            onChangeText={setLicenseNumber}
            placeholder="e.g. LAG-MECH-12345"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          />
          <Text style={styles.label}>INSURANCE POLICY # (OPTIONAL)</Text>
          <TextInput
            testID="insurance-input"
            value={insurancePolicy}
            onChangeText={setInsurancePolicy}
            placeholder="e.g. AXA-1234567"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          />

          <TouchableOpacity
            testID="mechanic-onboard-submit"
            disabled={busy}
            style={[styles.submit, (busy || picked.size === 0) && { opacity: 0.6 }]}
            onPress={submit}
          >
            {busy ? <ActivityIndicator color={colors.onPrimary} /> : (
              <>
                <Ionicons name="checkmark" size={18} color={colors.onPrimary} />
                <Text style={styles.submitText}>Submit application</Text>
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.primary, padding: 20 },
  heroTitle: { color: "#fff", fontSize: 22, fontWeight: "900" },
  heroSub: { color: "rgba(255,255,255,0.78)", fontSize: 13, marginTop: 6, lineHeight: 18 },

  label: { color: colors.textDim, fontSize: 11, fontWeight: "800", letterSpacing: 1.2, marginTop: 18, marginBottom: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 100, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.textDim, fontSize: 12, fontWeight: "700" },
  chipTextOn: { color: colors.onPrimary },

  input: { backgroundColor: colors.surface, color: colors.text, paddingHorizontal: 14, paddingVertical: Platform.OS === "ios" ? 12 : 10, borderRadius: 10, borderWidth: 1, borderColor: colors.borderSoft, fontSize: 14 },

  submit: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: colors.primary, height: 50, borderRadius: 100, marginTop: 26 },
  submitText: { color: colors.onPrimary, fontWeight: "800", fontSize: 14 },
});

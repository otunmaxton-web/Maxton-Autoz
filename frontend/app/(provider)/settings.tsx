import { useEffect, useState, useCallback } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, TextInput, Switch, Alert, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/src/api";
import { Pro } from "@/src/services/website";

const SPECIALTY_OPTIONS = [
  "Battery", "Tyre", "Towing", "Diagnostics", "Brakes", "AC/Cooling", "Electrical", "Engine", "Fuel Delivery", "Lockout", "Inspection", "Bodywork",
];

export default function Settings() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState<any>(null);

  const load = useCallback(async () => {
    try {
      const { profile: p } = await Pro.getSettings();
      setProfile(p || {});
    } catch { setProfile({}); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  function set<K extends string>(k: K, v: any) {
    setProfile((p: any) => ({ ...(p || {}), [k]: v }));
  }

  function toggleSpecialty(name: string) {
    const cur: string[] = Array.isArray(profile?.specialties) ? profile.specialties : [];
    const next = cur.includes(name) ? cur.filter((x) => x !== name) : [...cur, name];
    set("specialties", next);
  }

  async function save() {
    setSaving(true);
    try {
      await Pro.saveSettings({
        bank_name: profile?.bank_name || "",
        account_number: profile?.account_number || "",
        account_name: profile?.account_name || "",
        specialties: Array.isArray(profile?.specialties) ? profile.specialties : [],
        notify_new_jobs: !!profile?.notify_new_jobs,
        notify_messages: !!profile?.notify_messages,
        notify_payouts: !!profile?.notify_payouts,
        auto_accept: !!profile?.auto_accept,
      });
      if (Platform.OS === "web") window.alert("Settings saved"); else Alert.alert("Saved", "Settings updated.");
    } catch (e: any) {
      const msg = e?.response?.data?.error || e?.message || "Could not save";
      if (Platform.OS === "web") window.alert(msg); else Alert.alert("Error", msg);
    } finally { setSaving(false); }
  }

  if (loading) return (
    <SafeAreaView style={s.c}><View style={s.center}><ActivityIndicator color={colors.warning} /></View></SafeAreaView>
  );

  const specialties: string[] = Array.isArray(profile?.specialties) ? profile.specialties : [];

  return (
    <SafeAreaView style={s.c} edges={["top"]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn} testID="settings-back"><Ionicons name="chevron-back" color={colors.text} size={22} /></TouchableOpacity>
        <Text style={s.title}>Settings</Text>
        <TouchableOpacity onPress={save} disabled={saving} style={s.saveBtn} testID="settings-save">
          <Text style={s.saveTxt}>{saving ? "Saving…" : "Save"}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <Text style={s.sectionLabel}>PAYOUT ACCOUNT</Text>
        <View style={s.card}>
          <Text style={s.fieldLabel}>Bank name</Text>
          <TextInput value={profile?.bank_name || ""} onChangeText={(v) => set("bank_name", v)} placeholder="e.g. GTBank" placeholderTextColor={colors.textDim} style={s.input} testID="settings-bank" />
          <Text style={s.fieldLabel}>Account number</Text>
          <TextInput value={profile?.account_number || ""} onChangeText={(v) => set("account_number", v.replace(/\D/g, ""))} placeholder="10-digit NUBAN" placeholderTextColor={colors.textDim} keyboardType="number-pad" maxLength={10} style={s.input} testID="settings-account-number" />
          <Text style={s.fieldLabel}>Account name</Text>
          <TextInput value={profile?.account_name || ""} onChangeText={(v) => set("account_name", v)} placeholder="Full name on account" placeholderTextColor={colors.textDim} style={s.input} testID="settings-account-name" />
        </View>

        <Text style={[s.sectionLabel, { marginTop: 24 }]}>SPECIALTIES</Text>
        <View style={s.card}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {SPECIALTY_OPTIONS.map((name) => {
              const on = specialties.includes(name);
              return (
                <TouchableOpacity key={name} onPress={() => toggleSpecialty(name)} style={[s.pill, on && s.pillOn]} testID={`spec-${name}`}>
                  <Text style={[s.pillTxt, on && s.pillTxtOn]}>{name}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <Text style={[s.sectionLabel, { marginTop: 24 }]}>NOTIFICATIONS</Text>
        <View style={s.card}>
          {[
            { k: "notify_new_jobs", label: "New job offers" },
            { k: "notify_messages", label: "New messages" },
            { k: "notify_payouts", label: "Payouts & wallet" },
            { k: "auto_accept", label: "Auto-accept nearby jobs" },
          ].map((r) => (
            <View key={r.k} style={s.toggleRow}>
              <Text style={{ color: colors.text, fontSize: 14, fontWeight: "600", flex: 1 }}>{r.label}</Text>
              <Switch
                value={!!profile?.[r.k]}
                onValueChange={(v) => set(r.k, v)}
                thumbColor={profile?.[r.k] ? colors.warning : "#666"}
                trackColor={{ true: "rgba(245,158,11,0.4)", false: "#333" }}
                testID={`toggle-${r.k}`}
              />
            </View>
          ))}
        </View>

        <Text style={[s.sectionLabel, { marginTop: 24 }]}>ACCOUNT</Text>
        <View style={s.card}>
          <TouchableOpacity onPress={() => router.push("/change-password" as any)} style={s.linkRow} testID="settings-change-password">
            <Ionicons name="key-outline" color={colors.text} size={18} />
            <Text style={s.linkTxt}>Change password</Text>
            <Ionicons name="chevron-forward" color={colors.textDim} size={18} />
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: { flexDirection: "row", alignItems: "center", padding: 12, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 8 },
  backBtn: { padding: 8 },
  title: { flex: 1, color: colors.text, fontSize: 18, fontWeight: "800" },
  saveBtn: { backgroundColor: colors.warning, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 100 },
  saveTxt: { color: "#000", fontWeight: "800", fontSize: 13 },
  sectionLabel: { color: colors.textDim, fontSize: 11, fontWeight: "800", letterSpacing: 1.2, marginBottom: 8 },
  card: { backgroundColor: colors.surface, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: colors.border },
  fieldLabel: { color: colors.textDim, fontSize: 11, fontWeight: "700", letterSpacing: 1, marginBottom: 6, marginTop: 8 },
  input: { backgroundColor: "#1a1e28", borderRadius: 10, padding: 12, color: colors.text, borderWidth: 1, borderColor: colors.border, fontSize: 14 },
  pill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 100, backgroundColor: "#1a1e28", borderWidth: 1, borderColor: colors.border },
  pillOn: { backgroundColor: colors.warning, borderColor: colors.warning },
  pillTxt: { color: colors.textDim, fontWeight: "700", fontSize: 12 },
  pillTxtOn: { color: "#000" },
  toggleRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.05)" },
  linkRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  linkTxt: { flex: 1, color: colors.text, fontWeight: "600", fontSize: 14 },
});

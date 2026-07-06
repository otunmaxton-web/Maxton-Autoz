import { useEffect, useState, useCallback } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Switch, Alert, Platform, TextInput, Modal } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/src/api";
import { Pro } from "@/src/services/website";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function fmtMin(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export default function Schedule() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [schedule, setSchedule] = useState<Record<number, { start_min: number; end_min: number; active: boolean }>>({});
  const [blocked, setBlocked] = useState<Array<{ id: number; blocked_date: string; reason: string }>>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalDay, setModalDay] = useState<number>(0);
  const [modalStartH, setModalStartH] = useState("08");
  const [modalEndH, setModalEndH] = useState("18");
  const [blockDate, setBlockDate] = useState("");
  const [blockReason, setBlockReason] = useState("");

  const load = useCallback(async () => {
    try {
      const [sc, bl] = await Promise.all([Pro.getSchedule(), Pro.getBlockedDates()]);
      const map: Record<number, { start_min: number; end_min: number; active: boolean }> = {};
      for (let i = 0; i < 7; i++) map[i] = { start_min: 480, end_min: 1080, active: i >= 1 && i <= 5 };
      for (const r of sc) map[r.day_of_week] = { start_min: r.start_min, end_min: r.end_min, active: r.active };
      setSchedule(map);
      setBlocked(bl);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function toggleDay(dow: number) {
    setSchedule((s) => ({ ...s, [dow]: { ...s[dow], active: !s[dow].active } }));
  }

  function openEditor(dow: number) {
    setModalDay(dow);
    setModalStartH(String(Math.floor(schedule[dow].start_min / 60)).padStart(2, "0"));
    setModalEndH(String(Math.floor(schedule[dow].end_min / 60)).padStart(2, "0"));
    setModalOpen(true);
  }

  function applyModalHours() {
    const s = Math.max(0, Math.min(23, Number(modalStartH) || 8)) * 60;
    const e = Math.max(s + 30, Math.min(24, Number(modalEndH) || 18)) * 60;
    setSchedule((prev) => ({ ...prev, [modalDay]: { ...prev[modalDay], start_min: s, end_min: e } }));
    setModalOpen(false);
  }

  async function saveAll() {
    setSaving(true);
    try {
      const items = Object.entries(schedule).map(([k, v]) => ({
        day_of_week: Number(k), start_min: v.start_min, end_min: v.end_min, active: v.active,
      }));
      await Pro.saveSchedule(items);
      if (Platform.OS === "web") window.alert("Schedule saved"); else Alert.alert("Saved", "Weekly schedule updated.");
    } catch (e: any) {
      const msg = e?.response?.data?.error || e?.message || "Could not save";
      if (Platform.OS === "web") window.alert(msg); else Alert.alert("Error", msg);
    } finally { setSaving(false); }
  }

  async function addBlock() {
    const d = blockDate.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) {
      if (Platform.OS === "web") window.alert("Use format YYYY-MM-DD"); else Alert.alert("Invalid date", "Use YYYY-MM-DD");
      return;
    }
    try {
      await Pro.blockDate(d, blockReason);
      setBlockDate(""); setBlockReason("");
      const bl = await Pro.getBlockedDates();
      setBlocked(bl);
    } catch (e: any) {
      const msg = e?.response?.data?.error || e?.message || "Could not block";
      if (Platform.OS === "web") window.alert(msg); else Alert.alert("Error", msg);
    }
  }

  async function removeBlock(id: number) {
    try {
      await Pro.unblockDate(id);
      setBlocked((b) => b.filter((r) => r.id !== id));
    } catch (e: any) {
      const msg = e?.response?.data?.error || e?.message || "Could not remove";
      if (Platform.OS === "web") window.alert(msg); else Alert.alert("Error", msg);
    }
  }

  if (loading) return (
    <SafeAreaView style={s.c}><View style={s.center}><ActivityIndicator color={colors.warning} /></View></SafeAreaView>
  );

  return (
    <SafeAreaView style={s.c} edges={["top"]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn} testID="schedule-back"><Ionicons name="chevron-back" color={colors.text} size={22} /></TouchableOpacity>
        <Text style={s.title}>Schedule</Text>
        <TouchableOpacity onPress={saveAll} disabled={saving} testID="schedule-save" style={s.saveBtn}>
          <Text style={s.saveTxt}>{saving ? "Saving…" : "Save"}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <Text style={s.sectionLabel}>WEEKLY AVAILABILITY</Text>
        <View style={s.card}>
          {DAYS.map((label, dow) => {
            const row = schedule[dow];
            return (
              <View key={dow} style={s.dayRow}>
                <View style={{ flex: 1 }}>
                  <Text style={s.dayLabel}>{label}</Text>
                  <TouchableOpacity onPress={() => openEditor(dow)} disabled={!row?.active}>
                    <Text style={[s.dayHours, !row?.active && { opacity: 0.35 }]}>
                      {fmtMin(row?.start_min || 480)} – {fmtMin(row?.end_min || 1080)}
                    </Text>
                  </TouchableOpacity>
                </View>
                <Switch
                  value={row?.active ?? false}
                  onValueChange={() => toggleDay(dow)}
                  thumbColor={row?.active ? colors.warning : "#666"}
                  trackColor={{ true: "rgba(245,158,11,0.4)", false: "#333" }}
                  testID={`schedule-toggle-${dow}`}
                />
              </View>
            );
          })}
        </View>

        <Text style={[s.sectionLabel, { marginTop: 24 }]}>BLOCKED DATES</Text>
        <View style={s.card}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TextInput
              value={blockDate}
              onChangeText={setBlockDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={colors.textDim}
              style={[s.input, { flex: 1 }]}
              testID="block-date-input"
            />
            <TextInput
              value={blockReason}
              onChangeText={setBlockReason}
              placeholder="Reason (optional)"
              placeholderTextColor={colors.textDim}
              style={[s.input, { flex: 1.2 }]}
            />
            <TouchableOpacity onPress={addBlock} style={s.addBtn} testID="block-date-add"><Ionicons name="add" color={colors.text} size={20} /></TouchableOpacity>
          </View>
          {blocked.length === 0 ? (
            <Text style={{ color: colors.textDim, marginTop: 12, textAlign: "center" }}>No blocked dates.</Text>
          ) : blocked.map((b) => (
            <View key={b.id} style={s.blockRow}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: "700" }}>{b.blocked_date}</Text>
                {!!b.reason && <Text style={{ color: colors.textDim, fontSize: 12, marginTop: 2 }}>{b.reason}</Text>}
              </View>
              <TouchableOpacity onPress={() => removeBlock(b.id)} style={s.removeBtn} testID={`unblock-${b.id}`}>
                <Ionicons name="trash-outline" color={colors.warning} size={18} />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      </ScrollView>

      <Modal visible={modalOpen} transparent animationType="fade" onRequestClose={() => setModalOpen(false)}>
        <View style={s.modalBg}>
          <View style={s.modalCard}>
            <Text style={s.modalTitle}>{DAYS[modalDay]} hours</Text>
            <View style={{ flexDirection: "row", gap: 12, marginTop: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={s.hourLabel}>Start (hour)</Text>
                <TextInput value={modalStartH} onChangeText={setModalStartH} keyboardType="number-pad" maxLength={2} style={s.input} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.hourLabel}>End (hour)</Text>
                <TextInput value={modalEndH} onChangeText={setModalEndH} keyboardType="number-pad" maxLength={2} style={s.input} />
              </View>
            </View>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
              <TouchableOpacity onPress={() => setModalOpen(false)} style={[s.modalBtn, { backgroundColor: "#2a2f3a" }]}>
                <Text style={{ color: colors.text, fontWeight: "700" }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={applyModalHours} style={[s.modalBtn, { backgroundColor: colors.warning }]}>
                <Text style={{ color: "#000", fontWeight: "800" }}>Apply</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
  card: { backgroundColor: colors.surface, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: colors.border },
  dayRow: { flexDirection: "row", alignItems: "center", paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.05)" },
  dayLabel: { color: colors.text, fontSize: 15, fontWeight: "700" },
  dayHours: { color: colors.textDim, fontSize: 13, marginTop: 2 },
  input: { backgroundColor: "#1a1e28", borderRadius: 10, padding: 10, color: colors.text, borderWidth: 1, borderColor: colors.border, fontSize: 14 },
  addBtn: { backgroundColor: colors.warning, borderRadius: 10, width: 44, alignItems: "center", justifyContent: "center" },
  blockRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.05)", marginTop: 8 },
  removeBtn: { padding: 8 },
  modalBg: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center", padding: 16 },
  modalCard: { backgroundColor: colors.surface, borderRadius: 18, padding: 20, width: "100%", maxWidth: 340, borderWidth: 1, borderColor: colors.border },
  modalTitle: { color: colors.text, fontSize: 18, fontWeight: "800" },
  hourLabel: { color: colors.textDim, fontSize: 11, fontWeight: "700", marginBottom: 4, letterSpacing: 1 },
  modalBtn: { flex: 1, padding: 12, borderRadius: 100, alignItems: "center" },
});

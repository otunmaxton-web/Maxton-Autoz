/**
 * Admin — Bookings list with status filter + detail drawer.
 *
 * Filters: status pills (all / pending / confirmed / in_progress / completed / cancelled)
 *          + free-text search (name / email / phone)
 *
 * Tap a row to open the detail bottom sheet (view + change status + delete).
 *
 * API:
 *   GET    /api/admin/bookings?status=...&q=...   list
 *   PATCH  /api/admin/bookings?id=N               { status, notes? }
 *   DELETE /api/admin/bookings?id=N
 */
import { useEffect, useState, useCallback, useMemo } from "react";
import {
  View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator,
  RefreshControl, Alert, TextInput, Modal, KeyboardAvoidingView, Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/src/api";
import { websiteApi } from "@/src/services/website";

type Booking = {
  id: string;
  _id: string;
  name: string;
  email: string;
  phone: string;
  service: string;
  vehicle: string;
  preferred_date: string | null;
  preferred_time: string | null;
  location: string | null;
  notes: string | null;
  status: string;
  user_id: string | null;
  created_at: string;
};

const STATUS_TABS = [
  { key: "", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "confirmed", label: "Confirmed" },
  { key: "in_progress", label: "In Progress" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
];

const STATUS_COLOR: Record<string, string> = {
  pending: "#E0B96A",
  confirmed: "#3B82F6",
  in_progress: "#8B5CF6",
  completed: "#16A34A",
  cancelled: "#DC2626",
};

export default function AdminBookings() {
  const router = useRouter();
  const [rows, setRows] = useState<Booking[]>([]);
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [opening, setOpening] = useState<Booking | null>(null);
  const [busy, setBusy] = useState(false);
  const [notesDraft, setNotesDraft] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(query.trim()), 350);
    return () => clearTimeout(t);
  }, [query]);

  const load = useCallback(async () => {
    try {
      setError("");
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      if (debouncedQ) params.set("q", debouncedQ);
      const r = await websiteApi.get(`/admin/bookings${params.toString() ? "?" + params.toString() : ""}`);
      setRows(Array.isArray(r.data?.bookings) ? r.data.bookings : []);
    } catch (e: any) {
      const code = e?.response?.status;
      setError(code === 403 ? "Admin access only." : (e?.response?.data?.error || "Failed to load"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [status, debouncedQ]);
  useEffect(() => { load(); }, [load]);

  const open = (b: Booking) => {
    setOpening(b);
    setNotesDraft(b.notes || "");
  };

  const changeStatus = async (next: string) => {
    if (!opening) return;
    setBusy(true);
    try {
      const r = await websiteApi.patch(`/admin/bookings?id=${opening._id}`, { status: next, notes: notesDraft });
      const updated = r.data?.booking as Booking;
      setRows((rs) => rs.map((x) => (x._id === opening._id ? updated : x)));
      setOpening(updated);
    } catch (e: any) {
      Alert.alert("Could not update", e?.response?.data?.error || "Try again.");
    } finally {
      setBusy(false);
    }
  };
  const remove = () => {
    if (!opening) return;
    Alert.alert("Delete booking?", "This is permanent.", [
      { text: "Keep" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          setBusy(true);
          try {
            await websiteApi.delete(`/admin/bookings?id=${opening._id}`);
            setRows((rs) => rs.filter((x) => x._id !== opening._id));
            setOpening(null);
          } catch (e: any) {
            Alert.alert("Could not delete", e?.response?.data?.error || "Try again.");
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  const summary = useMemo(() => {
    const counts: Record<string, number> = {};
    rows.forEach((r) => { counts[r.status] = (counts[r.status] || 0) + 1; });
    return counts;
  }, [rows]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID="admin-bookings">
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView edges={["top"]} style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} testID="bookings-back">
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Bookings</Text>
        <View style={{ width: 36 }} />
      </SafeAreaView>

      <View style={styles.searchWrap}>
        <Ionicons name="search" size={16} color={colors.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search name / email / phone…"
          placeholderTextColor={colors.textMuted}
          style={styles.search}
          autoCorrect={false}
          autoCapitalize="none"
          testID="bookings-search"
        />
        {query.length > 0 ? (
          <TouchableOpacity onPress={() => setQuery("")} hitSlop={8}>
            <Ionicons name="close-circle" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        ) : null}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
        {STATUS_TABS.map((t) => (
          <TouchableOpacity
            key={t.key || "all"}
            onPress={() => setStatus(t.key)}
            style={[styles.tab, status === t.key && styles.tabActive]}
            testID={`bookings-tab-${t.key || "all"}`}
          >
            <Text style={[styles.tabText, status === t.key && styles.tabTextActive]}>
              {t.label}{t.key && summary[t.key] ? `  ${summary[t.key]}` : ""}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.textDim} />
        }
      >
        {loading ? (
          <View style={{ paddingTop: 40, alignItems: "center" }}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : error ? (
          <View style={styles.empty}>
            <Ionicons name="cloud-offline-outline" size={42} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>Could not load</Text>
            <Text style={styles.emptySub}>{error}</Text>
          </View>
        ) : rows.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="calendar-outline" size={42} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No bookings</Text>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            <Text style={styles.metaLine}>{rows.length} booking{rows.length === 1 ? "" : "s"}</Text>
            {rows.map((b) => (
              <TouchableOpacity
                key={b._id}
                onPress={() => open(b)}
                activeOpacity={0.7}
                style={styles.row}
                testID={`booking-${b._id}`}
              >
                <View style={{ flex: 1, gap: 3 }}>
                  <View style={styles.rowHead}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{b.name || "(no name)"}</Text>
                    <View style={[styles.statusPill, { backgroundColor: (STATUS_COLOR[b.status] || colors.textDim) + "22" }]}>
                      <Text style={[styles.statusText, { color: STATUS_COLOR[b.status] || colors.textDim }]} numberOfLines={1}>
                        {b.status.replace("_", " ")}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.rowMeta} numberOfLines={1}>{b.service || "(no service)"} · {b.email}</Text>
                  <Text style={styles.rowDim} numberOfLines={1}>
                    {b.preferred_date || "—"} {b.preferred_time || ""} · {b.location || "no location"}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Detail modal */}
      <Modal visible={!!opening} animationType="slide" transparent onRequestClose={() => setOpening(null)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.modalRoot}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle} numberOfLines={1}>{opening?.name || "Booking"}</Text>
              <TouchableOpacity onPress={() => setOpening(null)} hitSlop={10}>
                <Ionicons name="close" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>
            {opening ? (
              <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }} keyboardShouldPersistTaps="handled">
                <DetailRow label="Service" value={opening.service} />
                <DetailRow label="Email" value={opening.email} />
                <DetailRow label="Phone" value={opening.phone} />
                <DetailRow label="Vehicle" value={opening.vehicle || "—"} />
                <DetailRow label="Scheduled" value={`${opening.preferred_date || "—"} ${opening.preferred_time || ""}`.trim()} />
                <DetailRow label="Location" value={opening.location || "—"} />
                <DetailRow label="Booking ID" value={opening.id} />
                <DetailRow label="Created" value={new Date(opening.created_at).toLocaleString()} />

                <View style={{ gap: 6, marginTop: 8 }}>
                  <Text style={styles.fieldLabel}>NOTES</Text>
                  <TextInput
                    value={notesDraft}
                    onChangeText={(v) => setNotesDraft(v.slice(0, 2000))}
                    placeholder="Internal notes…"
                    placeholderTextColor={colors.textMuted}
                    style={[styles.input, { minHeight: 90, textAlignVertical: "top" }]}
                    multiline
                    testID="booking-notes"
                  />
                </View>

                <Text style={[styles.fieldLabel, { marginTop: 6 }]}>STATUS</Text>
                <View style={styles.statusGrid}>
                  {["pending", "confirmed", "in_progress", "completed", "cancelled"].map((s) => (
                    <TouchableOpacity
                      key={s}
                      onPress={() => changeStatus(s)}
                      style={[
                        styles.statusOption,
                        opening.status === s && { backgroundColor: (STATUS_COLOR[s] || colors.primary) + "22", borderColor: STATUS_COLOR[s] || colors.primary },
                      ]}
                      disabled={busy || opening.status === s}
                      testID={`booking-status-${s}`}
                    >
                      <Text style={[styles.statusOptionText, opening.status === s && { color: STATUS_COLOR[s], fontWeight: "900" }]}>
                        {s.replace("_", " ")}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>
            ) : null}
            <View style={styles.modalFoot}>
              <TouchableOpacity onPress={remove} style={[styles.btnGhost, { borderColor: "#DC2626" }]} disabled={busy} testID="booking-delete">
                <Ionicons name="trash-outline" size={14} color="#DC2626" />
                <Text style={[styles.btnGhostText, { color: "#DC2626" }]}>Delete</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setOpening(null)} style={styles.btnPrimary} disabled={busy} testID="booking-close">
                <Text style={styles.btnPrimaryText}>Done</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.dRow}>
      <Text style={styles.dLabel}>{label}</Text>
      <Text style={styles.dValue} numberOfLines={3}>{value || "—"}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingBottom: 10, backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  backBtn: { width: 36, height: 36, borderRadius: 100, justifyContent: "center", alignItems: "center", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft },
  headerTitle: { flex: 1, color: colors.text, fontSize: 16, fontWeight: "900", textAlign: "center" },

  searchWrap: { marginHorizontal: 16, marginTop: 10, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 100, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft },
  search: { flex: 1, color: colors.text, fontSize: 14, paddingVertical: 0 },

  tabRow: { paddingHorizontal: 16, paddingVertical: 12, gap: 6 },
  tab: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 100, borderWidth: 1, borderColor: colors.borderSoft, backgroundColor: colors.surface },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { color: colors.textDim, fontSize: 12, fontWeight: "700" },
  tabTextActive: { color: colors.onPrimary, fontWeight: "900" },

  metaLine: { color: colors.textDim, fontSize: 11, fontWeight: "700", marginVertical: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.borderSoft },
  rowHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  rowTitle: { color: colors.text, fontSize: 14, fontWeight: "900", flex: 1 },
  rowMeta: { color: colors.textDim, fontSize: 12 },
  rowDim: { color: colors.textDim, fontSize: 11 },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 100 },
  statusText: { fontSize: 10, fontWeight: "900", letterSpacing: 0.6, textTransform: "uppercase" },

  modalRoot: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end" },
  modalCard: { backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: "92%" },
  modalHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 16, borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  modalTitle: { color: colors.text, fontSize: 16, fontWeight: "900", flex: 1 },
  modalFoot: { flexDirection: "row", justifyContent: "flex-end", gap: 10, padding: 16, borderTopWidth: 1, borderTopColor: colors.borderSoft },

  dRow: { flexDirection: "row", gap: 12, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  dLabel: { width: 90, color: colors.textDim, fontSize: 11, fontWeight: "800", letterSpacing: 0.6 },
  dValue: { flex: 1, color: colors.text, fontSize: 13 },

  fieldLabel: { color: colors.textDim, fontSize: 10, fontWeight: "900", letterSpacing: 1.2 },
  input: { backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1, borderColor: colors.borderSoft, paddingHorizontal: 12, paddingVertical: 10, color: colors.text, fontSize: 14 },

  statusGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  statusOption: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 100, borderWidth: 1, borderColor: colors.borderSoft, backgroundColor: colors.bg },
  statusOptionText: { color: colors.textDim, fontSize: 12, fontWeight: "700", textTransform: "capitalize" },

  btnGhost: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 100, borderWidth: 1, borderColor: colors.borderSoft },
  btnGhostText: { color: colors.text, fontSize: 12, fontWeight: "900" },
  btnPrimary: { paddingHorizontal: 22, paddingVertical: 10, borderRadius: 100, backgroundColor: colors.primary },
  btnPrimaryText: { color: colors.onPrimary, fontSize: 13, fontWeight: "900" },

  empty: { padding: 40, alignItems: "center", gap: 8 },
  emptyTitle: { color: colors.text, fontSize: 14, fontWeight: "800" },
  emptySub: { color: colors.textDim, fontSize: 13, textAlign: "center" },
});

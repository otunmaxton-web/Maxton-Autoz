/**
 * Admin — Bookings (1:1 port of /admin/bookings on website).
 *
 * Endpoint: GET/PATCH/DELETE /api/admin/bookings
 */
import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator,
  RefreshControl, Alert, ScrollView, Modal, Pressable,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import AdminShell, { ADMIN_THEME as T } from "@/src/components/AdminShell";
import { websiteApi } from "@/src/services/website";

type Booking = {
  id: string; _id: string;
  name: string; email: string; phone: string;
  service: string; vehicle: string;
  preferred_date: string; preferred_time: string;
  location: string; notes: string;
  status: string; user_id: string | null; created_at: string;
  // Session B follow-up — live dispatch visibility. Populated by the
  // /api/admin/bookings jobs-table join. Null until a mechanic is offered
  // the job.
  assigned_mechanic_id: number | null;
  assigned_mechanic_name: string | null;
  job_status: string | null;
};

const STATUSES = ["pending", "confirmed", "in_progress", "completed", "cancelled"] as const;
const STATUS_STYLE: Record<string, { bg: string; fg: string }> = {
  pending:     { bg: T.amber100,  fg: T.amber800 },
  confirmed:   { bg: T.emerald50, fg: T.emerald700 },
  in_progress: { bg: T.sky100,    fg: T.sky800 },
  completed:   { bg: T.ink100,    fg: T.ink700 },
  cancelled:   { bg: T.rose50,    fg: T.rose700 },
};

export default function AdminBookings() {
  const router = useRouter();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<string>("");
  const [statusModal, setStatusModal] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState("");
  const [busyId, setBusyId] = useState("");

  const load = useCallback(async () => {
    setErr("");
    try {
      const p = new URLSearchParams();
      if (q.trim()) p.set("q", q.trim());
      if (filter) p.set("status", filter);
      const r = await websiteApi.get(`/admin/bookings${p.toString() ? "?" + p : ""}`);
      setBookings(Array.isArray(r.data?.bookings) ? r.data.bookings : []);
    } catch (e: any) {
      setErr(e?.response?.status === 403 ? "Admin access only." : (e?.response?.data?.error || "Network error."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [q, filter]);
  useEffect(() => { load(); }, [load]);

  // Auto-refresh every 12s so admin sees live job dispatch state on mobile
  // just like on the web /admin/bookings page. Cheap polling until Session C
  // lands Pusher/Ably real-time push.
  useEffect(() => {
    const t = setInterval(() => { load(); }, 12000);
    return () => clearInterval(t);
  }, [load]);

  const updateStatus = async (b: Booking, status: string) => {
    setBusyId(b._id);
    setStatusModal(null);
    try {
      await websiteApi.patch(`/admin/bookings?id=${b._id}`, { status });
      setBookings((bs) => bs.map((x) => x._id === b._id ? { ...x, status } : x));
    } catch (e: any) {
      Alert.alert("Could not update", e?.response?.data?.error || "Try again.");
    } finally { setBusyId(""); }
  };
  const remove = (b: Booking) => {
    Alert.alert("Delete booking?", `Delete booking ${b.id}?`, [
      { text: "Cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          setBusyId(b._id);
          try {
            await websiteApi.delete(`/admin/bookings?id=${b._id}`);
            setBookings((bs) => bs.filter((x) => x._id !== b._id));
          } catch (e: any) {
            Alert.alert("Could not delete", e?.response?.data?.error || "Try again.");
          } finally { setBusyId(""); }
        },
      },
    ]);
  };

  return (
    <AdminShell refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={T.navy} />}>
      <Text style={s.h1}>Bookings.</Text>
      <Text style={s.subtitle}>Review and update service bookings from every customer.</Text>

      <View style={s.searchRow}>
        <View style={s.searchInputWrap}>
          <Ionicons name="search" size={14} color={T.ink400} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search name / email / booking ID…"
            placeholderTextColor={T.ink400}
            style={s.searchInput}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            onSubmitEditing={load}
            testID="bookings-search-input"
          />
        </View>
        <TouchableOpacity onPress={load} style={s.btnPrimary} testID="bookings-apply">
          <Text style={s.btnPrimaryText}>Apply</Text>
        </TouchableOpacity>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filterRow}>
        <FilterPill label="All statuses" active={filter === ""} onPress={() => setFilter("")} />
        {STATUSES.map((st) => (
          <FilterPill key={st} label={st.replace("_", " ")} active={filter === st} onPress={() => setFilter(st)} />
        ))}
      </ScrollView>

      {err ? (
        <View style={s.errBox}>
          <Ionicons name="alert-circle" size={16} color={T.rose700} />
          <Text style={s.errText}>{err}</Text>
        </View>
      ) : null}

      {loading ? (
        <View style={{ paddingTop: 30, alignItems: "center" }}><ActivityIndicator color={T.navy} /></View>
      ) : bookings.length === 0 ? (
        <Text style={s.empty}>No bookings match.</Text>
      ) : bookings.map((b) => {
        const sty = STATUS_STYLE[b.status] || { bg: T.ink100, fg: T.ink700 };
        return (
          <View key={b._id} style={s.card} testID={`booking-${b._id}`}>
            <View style={s.cardTopRow}>
              <View style={{ flex: 1 }}>
                <View style={s.titleRow}>
                  <Text style={s.bookService} numberOfLines={1}>{(b.service || "").replace(/-/g, " ")}</Text>
                  <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: sty.bg }}>
                    <Text style={{ color: sty.fg, fontSize: 9, fontWeight: "900", letterSpacing: 0.8 }}>{b.status.replace("_", " ").toUpperCase()}</Text>
                  </View>
                </View>
                <Text style={s.bookMeta} numberOfLines={1}>
                  <Text style={{ color: T.navy, fontWeight: "900" }}>{b.name}</Text>  ·  {b.email}  ·  {b.phone}
                </Text>
                <Text style={s.bookMeta} numberOfLines={1}>{b.preferred_date || "—"} {b.preferred_time || ""} · {b.location || "no location"}</Text>
                {b.vehicle ? <Text style={s.bookMeta}>Vehicle: <Text style={{ color: T.navy, fontWeight: "900" }}>{b.vehicle}</Text></Text> : null}
                {/* Assigned pro row — enriched by the /api/admin/bookings join. */}
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}>
                  <Ionicons name="person" size={11} color={b.assigned_mechanic_id ? T.emerald700 : T.ink400} />
                  {b.assigned_mechanic_id ? (
                    <>
                      <Text style={{ fontSize: 11, fontWeight: "900", color: T.emerald700 }} numberOfLines={1}>
                        {b.assigned_mechanic_name || `mechanic-${b.assigned_mechanic_id}`}
                      </Text>
                      {b.job_status ? (
                        <View style={{ paddingHorizontal: 5, paddingVertical: 1, borderRadius: 3, backgroundColor: T.emerald50 }}>
                          <Text style={{ fontSize: 8, fontWeight: "900", color: T.emerald700, letterSpacing: 0.5 }}>{b.job_status.toUpperCase()}</Text>
                        </View>
                      ) : null}
                    </>
                  ) : (
                    <Text style={{ fontSize: 11, color: T.ink400 }}>Awaiting dispatch</Text>
                  )}
                </View>
                {b.notes ? <Text style={s.bookNote} numberOfLines={2}>{b.notes}</Text> : null}
              </View>
              <View style={{ alignItems: "flex-end", gap: 10 }}>
                <Text style={s.bookId}>#{b.id}</Text>
                <View style={{ flexDirection: "row", gap: 4 }}>
                  <TouchableOpacity
                    onPress={() => router.push(`/admin-console/bookings/${b._id}`)}
                    style={s.flowBtn}
                    testID={`booking-flow-${b._id}`}
                  >
                    <Ionicons name="git-branch-outline" size={11} color="#fff" />
                    <Text style={s.flowBtnText}>Flow</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setStatusModal(b)}
                    disabled={busyId === b._id}
                    style={[s.smallBtn, busyId === b._id && { opacity: 0.3 }]}
                    testID={`booking-status-${b._id}`}
                  >
                    <Text style={s.smallBtnText} numberOfLines={1}>{b.status.replace("_", " ")}</Text>
                    <Ionicons name="chevron-down" size={11} color={T.navy} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => remove(b)}
                    disabled={busyId === b._id}
                    style={[s.deleteBtn, busyId === b._id && { opacity: 0.3 }]}
                    testID={`booking-delete-${b._id}`}
                  >
                    <Ionicons name="trash-outline" size={13} color={T.rose600} />
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </View>
        );
      })}

      <Modal visible={!!statusModal} animationType="fade" transparent onRequestClose={() => setStatusModal(null)}>
        <Pressable style={s.modalBackdrop} onPress={() => setStatusModal(null)}>
          <Pressable style={s.modalCard} onPress={(e) => e.stopPropagation()}>
            <Text style={s.modalTitle}>Change status</Text>
            <Text style={s.modalSub} numberOfLines={1}>#{statusModal?.id}</Text>
            <View style={{ gap: 6, marginTop: 14 }}>
              {STATUSES.map((st) => (
                <TouchableOpacity
                  key={st}
                  onPress={() => statusModal && updateStatus(statusModal, st)}
                  style={[s.statusOpt, statusModal?.status === st && s.statusOptActive]}
                  testID={`status-opt-${st}`}
                >
                  <Text style={[s.statusOptText, statusModal?.status === st && { color: "#fff", fontWeight: "900" }]}>{st.replace("_", " ")}</Text>
                  {statusModal?.status === st ? <Ionicons name="checkmark" size={14} color="#fff" /> : null}
                </TouchableOpacity>
              ))}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </AdminShell>
  );
}

function FilterPill({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} style={[s.filterPill, active && s.filterPillActive]}>
      <Text style={[s.filterPillText, active && { color: "#fff" }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  h1: { color: T.navy, fontSize: 30, fontWeight: "900", letterSpacing: -0.8 },
  subtitle: { color: T.ink500, fontSize: 12, marginTop: 4 },

  searchRow: { flexDirection: "row", gap: 8, marginTop: 18 },
  searchInputWrap: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, backgroundColor: "#fff", borderWidth: 1, borderColor: T.ink200 },
  searchInput: { flex: 1, color: T.navy, fontSize: 14, paddingVertical: 0, fontWeight: "600" },
  btnPrimary: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 100, backgroundColor: T.navy, justifyContent: "center" },
  btnPrimaryText: { color: "#fff", fontSize: 13, fontWeight: "900" },

  filterRow: { gap: 6, marginTop: 12, paddingRight: 16 },
  filterPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 100, backgroundColor: "#fff", borderWidth: 1, borderColor: T.ink200 },
  filterPillActive: { backgroundColor: T.navy, borderColor: T.navy },
  filterPillText: { color: T.navy, fontSize: 12, fontWeight: "800", textTransform: "capitalize" },

  errBox: { flexDirection: "row", gap: 8, padding: 12, borderRadius: 12, backgroundColor: T.rose50, borderWidth: 1, borderColor: T.rose200, marginTop: 14 },
  errText: { flex: 1, color: T.rose700, fontSize: 12, fontWeight: "700" },
  empty: { padding: 30, textAlign: "center", color: T.ink500, fontSize: 12 },

  card: { backgroundColor: "#fff", borderWidth: 1, borderColor: T.ink200, borderRadius: 16, padding: 16, marginTop: 14 },
  cardTopRow: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  bookService: { color: T.navy, fontSize: 15, fontWeight: "900", textTransform: "capitalize", flexShrink: 1 },
  bookMeta: { color: T.ink500, fontSize: 11, marginTop: 4 },
  bookNote: { color: T.ink500, fontSize: 11, marginTop: 6, fontStyle: "italic" },
  bookId: { color: T.ink500, fontSize: 10, fontWeight: "800" },
  smallBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: T.ink50, borderWidth: 1, borderColor: T.ink200 },
  smallBtnText: { color: T.navy, fontSize: 11, fontWeight: "800", textTransform: "capitalize", maxWidth: 90 },
  flowBtn: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 8, backgroundColor: T.navy },
  flowBtnText: { color: "#fff", fontSize: 10, fontWeight: "900", letterSpacing: 0.6 },
  deleteBtn: { width: 30, height: 30, borderRadius: 8, justifyContent: "center", alignItems: "center", backgroundColor: T.rose50 },

  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center", padding: 24 },
  modalCard: { backgroundColor: "#fff", borderRadius: 16, padding: 18, width: "100%", maxWidth: 320 },
  modalTitle: { color: T.navy, fontSize: 16, fontWeight: "900" },
  modalSub: { color: T.ink500, fontSize: 11, marginTop: 2 },
  statusOpt: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: T.ink200 },
  statusOptActive: { backgroundColor: T.navy, borderColor: T.navy },
  statusOptText: { color: T.navy, fontSize: 13, fontWeight: "700", textTransform: "capitalize" },
});

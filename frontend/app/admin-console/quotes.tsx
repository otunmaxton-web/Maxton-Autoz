/**
 * Admin — Quotes (1:1 port of /admin/quotes on website).
 *
 * Endpoint: GET/PATCH/DELETE /api/admin/quotes
 */
import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator,
  RefreshControl, Alert, ScrollView, Modal, Pressable, Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AdminShell, { ADMIN_THEME as T } from "@/src/components/AdminShell";
import { websiteApi } from "@/src/services/website";

type Quote = {
  id: string; _id: string;
  name: string; email: string; phone: string;
  service: string; vehicle: string; description: string;
  photo_count: number; photos?: string[];
  status: string; user_id: string | null; created_at: string;
};

const STATUSES = ["new", "reviewing", "sent", "approved", "declined"] as const;
const STATUS_STYLE: Record<string, { bg: string; fg: string }> = {
  new:       { bg: T.amber100,  fg: T.amber800 },
  reviewing: { bg: T.sky100,    fg: T.sky800 },
  sent:      { bg: T.emerald50, fg: T.emerald700 },
  approved:  { bg: T.emerald50, fg: T.emerald700 },
  declined:  { bg: T.rose50,    fg: T.rose700 },
};

export default function AdminQuotes() {
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<string>("");
  const [statusModal, setStatusModal] = useState<Quote | null>(null);
  const [viewing, setViewing] = useState<Quote | null>(null);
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
      const r = await websiteApi.get(`/admin/quotes${p.toString() ? "?" + p : ""}`);
      setQuotes(Array.isArray(r.data?.quotes) ? r.data.quotes : []);
    } catch (e: any) {
      setErr(e?.response?.status === 403 ? "Admin access only." : (e?.response?.data?.error || "Network error."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [q, filter]);
  useEffect(() => { load(); }, [load]);

  const updateStatus = async (qt: Quote, status: string) => {
    setBusyId(qt._id);
    setStatusModal(null);
    try {
      await websiteApi.patch(`/admin/quotes?id=${qt._id}`, { status });
      setQuotes((qs) => qs.map((x) => x._id === qt._id ? { ...x, status } : x));
    } catch (e: any) {
      Alert.alert("Could not update", e?.response?.data?.error || "Try again.");
    } finally { setBusyId(""); }
  };
  const remove = (qt: Quote) => {
    Alert.alert("Delete quote?", `Delete quote ${qt.id}?`, [
      { text: "Cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          setBusyId(qt._id);
          try {
            await websiteApi.delete(`/admin/quotes?id=${qt._id}`);
            setQuotes((qs) => qs.filter((x) => x._id !== qt._id));
          } catch (e: any) {
            Alert.alert("Could not delete", e?.response?.data?.error || "Try again.");
          } finally { setBusyId(""); }
        },
      },
    ]);
  };

  return (
    <AdminShell refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={T.navy} />}>
      <Text style={s.h1}>Quotes.</Text>
      <Text style={s.subtitle}>Manage customer quote requests with photo attachments.</Text>

      <View style={s.searchRow}>
        <View style={s.searchInputWrap}>
          <Ionicons name="search" size={14} color={T.ink400} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search name / email / quote ID…"
            placeholderTextColor={T.ink400}
            style={s.searchInput}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            onSubmitEditing={load}
            testID="quotes-search-input"
          />
        </View>
        <TouchableOpacity onPress={load} style={s.btnPrimary} testID="quotes-apply">
          <Text style={s.btnPrimaryText}>Apply</Text>
        </TouchableOpacity>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filterRow}>
        <FilterPill label="All statuses" active={filter === ""} onPress={() => setFilter("")} />
        {STATUSES.map((st) => (
          <FilterPill key={st} label={st} active={filter === st} onPress={() => setFilter(st)} />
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
      ) : quotes.length === 0 ? (
        <Text style={s.empty}>No quotes match.</Text>
      ) : quotes.map((qt) => {
        const sty = STATUS_STYLE[qt.status] || { bg: T.ink100, fg: T.ink700 };
        return (
          <View key={qt._id} style={s.card} testID={`quote-${qt._id}`}>
            <View style={s.cardTopRow}>
              <View style={{ flex: 1 }}>
                <View style={s.titleRow}>
                  <Text style={s.bookService} numberOfLines={1}>{(qt.service || "").replace(/-/g, " ")}</Text>
                  <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: sty.bg }}>
                    <Text style={{ color: sty.fg, fontSize: 9, fontWeight: "900", letterSpacing: 0.8 }}>{qt.status.toUpperCase()}</Text>
                  </View>
                </View>
                <Text style={s.bookMeta}>
                  <Text style={{ color: T.navy, fontWeight: "900" }}>{qt.name}</Text>  ·  {qt.email}  ·  {qt.phone}
                </Text>
                {qt.vehicle ? <Text style={s.bookMeta}>Vehicle: <Text style={{ color: T.navy, fontWeight: "900" }}>{qt.vehicle}</Text></Text> : null}
                {qt.description ? <Text style={s.bookNote} numberOfLines={3}>{qt.description}</Text> : null}
                {qt.photo_count > 0 ? (
                  <TouchableOpacity onPress={() => setViewing(qt)} style={s.photoBtn} testID={`quote-photos-${qt._id}`}>
                    <Ionicons name="camera" size={12} color={T.navy} />
                    <Text style={s.photoBtnText}>{qt.photo_count} photo{qt.photo_count === 1 ? "" : "s"}</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              <View style={{ alignItems: "flex-end", gap: 10 }}>
                <Text style={s.bookId}>#{qt.id}</Text>
                <View style={{ flexDirection: "row", gap: 4 }}>
                  <TouchableOpacity
                    onPress={() => setStatusModal(qt)}
                    disabled={busyId === qt._id}
                    style={[s.smallBtn, busyId === qt._id && { opacity: 0.3 }]}
                    testID={`quote-status-${qt._id}`}
                  >
                    <Text style={s.smallBtnText} numberOfLines={1}>{qt.status}</Text>
                    <Ionicons name="chevron-down" size={11} color={T.navy} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => remove(qt)}
                    disabled={busyId === qt._id}
                    style={[s.deleteBtn, busyId === qt._id && { opacity: 0.3 }]}
                    testID={`quote-delete-${qt._id}`}
                  >
                    <Ionicons name="trash-outline" size={13} color={T.rose600} />
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </View>
        );
      })}

      {/* Status modal */}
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
                  <Text style={[s.statusOptText, statusModal?.status === st && { color: "#fff", fontWeight: "900" }]}>{st}</Text>
                  {statusModal?.status === st ? <Ionicons name="checkmark" size={14} color="#fff" /> : null}
                </TouchableOpacity>
              ))}
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Photo viewer modal */}
      <Modal visible={!!viewing} animationType="slide" transparent onRequestClose={() => setViewing(null)}>
        <Pressable style={s.photoModalBackdrop} onPress={() => setViewing(null)}>
          <Pressable style={s.photoModalCard} onPress={(e) => e.stopPropagation()}>
            <View style={s.photoModalHead}>
              <Text style={s.modalTitle}>Photos</Text>
              <TouchableOpacity onPress={() => setViewing(null)} hitSlop={10}>
                <Ionicons name="close" size={20} color={T.navy} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ padding: 14, gap: 10 }}>
              {(viewing?.photos || []).length === 0 ? (
                <Text style={s.empty}>No photos.</Text>
              ) : viewing!.photos!.map((url, i) => (
                <Image key={i} source={{ uri: url }} resizeMode="cover" style={s.photo} />
              ))}
            </ScrollView>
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
  smallBtnText: { color: T.navy, fontSize: 11, fontWeight: "800", textTransform: "capitalize", maxWidth: 80 },
  deleteBtn: { width: 30, height: 30, borderRadius: 8, justifyContent: "center", alignItems: "center", backgroundColor: T.rose50 },

  photoBtn: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 8, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 6, backgroundColor: T.ink100, alignSelf: "flex-start" },
  photoBtnText: { color: T.navy, fontSize: 10, fontWeight: "900" },

  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center", padding: 24 },
  modalCard: { backgroundColor: "#fff", borderRadius: 16, padding: 18, width: "100%", maxWidth: 320 },
  modalTitle: { color: T.navy, fontSize: 16, fontWeight: "900" },
  modalSub: { color: T.ink500, fontSize: 11, marginTop: 2 },
  statusOpt: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: T.ink200 },
  statusOptActive: { backgroundColor: T.navy, borderColor: T.navy },
  statusOptText: { color: T.navy, fontSize: 13, fontWeight: "700", textTransform: "capitalize" },

  photoModalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "flex-end" },
  photoModalCard: { backgroundColor: "#fff", borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: "90%" },
  photoModalHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 16, borderBottomWidth: 1, borderBottomColor: T.ink200 },
  photo: { width: "100%", aspectRatio: 1, borderRadius: 10, backgroundColor: T.ink100 },
});

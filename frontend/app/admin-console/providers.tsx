/**
 * Admin — Providers / Mechanics.
 *
 * Session B follow-up: now hits `/api/admin/professionals` (not
 * `/api/admin/mechanics`) so the mobile admin console gets the SAME doc
 * rollup + image previews + per-doc approve/reject workflow as the website
 * `/admin/professionals` page. This is what lets admins verify a Pro's KYC
 * (NIN, DL, insurance, vehicle photo, etc.) before the Pro can go online.
 *
 * Backend enforcement: `pro.mts` `availabilityHandler` returns 403 when
 * mechanic.status !== "approved", so a pending pro physically cannot flip
 * online until admin approves them here.
 */
import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, RefreshControl,
  Alert, Modal, Pressable, ScrollView, Image, TextInput,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AdminShell, { ADMIN_THEME as T } from "@/src/components/AdminShell";
import { websiteApi } from "@/src/services/website";

type Doc = {
  id: number;
  doc_type: string;
  doc_number?: string | null;
  expires_at?: string | null;
  data_url?: string | null;
  status: "pending" | "approved" | "rejected";
  review_note?: string | null;
  uploaded_at: string;
};

type Professional = {
  mechanic_id: number;
  user_id: number;
  name: string;
  email: string;
  phone: string;
  status: "pending" | "approved" | "rejected" | "suspended";
  online: boolean;
  active?: boolean;
  rating?: number;
  jobs_completed?: number;
  created_at: string;
  docs: Doc[];
  doc_count: number;
  docs_approved: number;
  docs_pending: number;
};

const DOC_LABELS: Record<string, string> = {
  nin: "NIN",
  drivers_license: "Driver's License",
  proof_of_address: "Proof of Address",
  passport_photo: "Passport Photo",
  professional_id: "Professional ID",
  vehicle_registration: "Vehicle Registration",
  insurance: "Insurance",
  vehicle_photo: "Vehicle Photo",
};

const STATUS_STYLE: Record<string, { bg: string; fg: string }> = {
  pending:   { bg: T.amber100, fg: T.amber800 },
  approved:  { bg: T.emerald50, fg: T.emerald700 },
  rejected:  { bg: T.rose50, fg: T.rose700 },
  suspended: { bg: T.ink100, fg: T.ink700 },
};

const FILTERS = [
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "suspended", label: "Suspended" },
];

export default function AdminProviders() {
  const [rows, setRows] = useState<Professional[]>([]);
  const [filter, setFilter] = useState<"pending" | "approved" | "suspended">("pending");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [reviewing, setReviewing] = useState<Professional | null>(null);
  const [reviewNote, setReviewNote] = useState("");

  const load = useCallback(async () => {
    setErr("");
    try {
      const r = await websiteApi.get(`/admin/professionals?status=${filter}`);
      setRows(Array.isArray(r.data?.professionals) ? r.data.professionals : []);
    } catch (e: any) {
      setErr(e?.response?.status === 403 ? "Admin access only." : e?.response?.data?.error || "Failed to load");
    } finally {
      setLoading(false); setRefreshing(false);
    }
  }, [filter]);

  useEffect(() => { load(); }, [load]);

  async function actOnPro(p: Professional, action: "approve" | "reject" | "suspend" | "activate") {
    setBusyId(p.mechanic_id);
    try {
      await websiteApi.post("/admin/professionals", { mechanic_id: p.mechanic_id, action, note: reviewNote });
      await load();
      setReviewing(null);
      setReviewNote("");
    } catch (e: any) {
      Alert.alert("Action failed", e?.response?.data?.error || "Try again.");
    } finally { setBusyId(null); }
  }

  async function actOnDoc(p: Professional, docId: number, docAction: "approve" | "reject") {
    setBusyId(p.mechanic_id);
    try {
      await websiteApi.post("/admin/professionals", { mechanic_id: p.mechanic_id, document_id: docId, doc_action: docAction, note: reviewNote });
      // Optimistic: bump the doc status inline
      setReviewing((prev) => prev ? { ...prev, docs: prev.docs.map((d) => d.id === docId ? { ...d, status: docAction === "approve" ? "approved" : "rejected" } : d) } : prev);
      // background refresh
      load();
    } catch (e: any) {
      Alert.alert("Doc action failed", e?.response?.data?.error || "Try again.");
    } finally { setBusyId(null); }
  }

  return (
    <AdminShell refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={T.navy} />}>
      <Text style={s.title}>Service Pro Applications</Text>
      <Text style={s.subtitle}>Review KYC docs and approve or reject professional accounts.</Text>

      <View style={s.filterRow}>
        {FILTERS.map((f) => (
          <TouchableOpacity key={f.key} onPress={() => setFilter(f.key as any)} style={[s.filterBtn, filter === f.key && s.filterBtnActive]} testID={`filter-${f.key}`}>
            <Text style={[s.filterTxt, filter === f.key && { color: "#fff" }]}>{f.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {err ? <Text style={s.err}>{err}</Text> : null}
      {loading ? (
        <View style={{ paddingTop: 30, alignItems: "center" }}><ActivityIndicator color={T.navy} /></View>
      ) : rows.length === 0 ? (
        <Text style={s.empty}>No {filter} professionals.</Text>
      ) : rows.map((p) => {
        const sty = STATUS_STYLE[p.status] || STATUS_STYLE.pending;
        return (
          <View key={p.mechanic_id} style={s.card} testID={`pro-${p.mechanic_id}`}>
            <View style={s.cardTop}>
              <View style={{ flex: 1 }}>
                <Text style={s.name}>{p.name || "(no name)"}</Text>
                <Text style={s.meta}>{p.email} · {p.phone}</Text>
                <Text style={s.meta}>Signed up {new Date(p.created_at).toLocaleDateString()}</Text>
              </View>
              <View style={{ alignItems: "flex-end", gap: 8 }}>
                <View style={{ paddingHorizontal: 6, paddingVertical: 3, borderRadius: 4, backgroundColor: sty.bg }}>
                  <Text style={{ color: sty.fg, fontSize: 9, fontWeight: "900", letterSpacing: 0.8 }}>{p.status.toUpperCase()}</Text>
                </View>
                {p.online ? <View style={s.onlineDot}><View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: T.emerald500 }} /><Text style={{ color: T.emerald700, fontSize: 9, fontWeight: "900" }}>ONLINE</Text></View> : null}
              </View>
            </View>
            <View style={s.docRow}>
              <Ionicons name="document-attach" size={14} color={T.ink500} />
              <Text style={s.docTxt}>
                {p.doc_count === 0 ? "No documents uploaded yet" : `${p.doc_count} doc${p.doc_count === 1 ? "" : "s"} · ${p.docs_approved} approved · ${p.docs_pending} pending`}
              </Text>
            </View>
            <View style={s.actRow}>
              <TouchableOpacity onPress={() => { setReviewing(p); setReviewNote(""); }} style={s.reviewBtn} testID={`review-${p.mechanic_id}`} disabled={p.doc_count === 0}>
                <Ionicons name="eye-outline" size={13} color={p.doc_count === 0 ? T.ink400 : T.navy} />
                <Text style={[s.reviewTxt, p.doc_count === 0 && { color: T.ink400 }]}>Review docs</Text>
              </TouchableOpacity>
              {p.status === "pending" ? (
                <>
                  <TouchableOpacity onPress={() => actOnPro(p, "approve")} disabled={busyId === p.mechanic_id} style={s.approveBtn} testID={`approve-${p.mechanic_id}`}>
                    <Ionicons name="checkmark" size={13} color="#fff" />
                    <Text style={s.approveTxt}>Approve</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => Alert.alert("Reject applicant?", p.email, [{ text: "Cancel" }, { text: "Reject", style: "destructive", onPress: () => actOnPro(p, "reject") }])} disabled={busyId === p.mechanic_id} style={s.rejectBtn} testID={`reject-${p.mechanic_id}`}>
                    <Ionicons name="close" size={13} color={T.rose700} />
                    <Text style={s.rejectTxt}>Reject</Text>
                  </TouchableOpacity>
                </>
              ) : p.status === "approved" ? (
                <TouchableOpacity onPress={() => Alert.alert("Suspend pro?", p.email, [{ text: "Cancel" }, { text: "Suspend", style: "destructive", onPress: () => actOnPro(p, "suspend") }])} disabled={busyId === p.mechanic_id} style={s.rejectBtn}>
                  <Ionicons name="pause" size={13} color={T.rose700} />
                  <Text style={s.rejectTxt}>Suspend</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity onPress={() => actOnPro(p, "activate")} disabled={busyId === p.mechanic_id} style={s.approveBtn}>
                  <Ionicons name="play" size={13} color="#fff" />
                  <Text style={s.approveTxt}>Re-activate</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        );
      })}

      {/* Document review modal */}
      <Modal visible={!!reviewing} animationType="slide" onRequestClose={() => setReviewing(null)}>
        <View style={s.modalRoot}>
          <View style={s.modalHeader}>
            <TouchableOpacity onPress={() => setReviewing(null)} style={{ padding: 8 }}>
              <Ionicons name="close" size={22} color={T.navy} />
            </TouchableOpacity>
            <Text style={s.modalTitle}>{reviewing?.name}</Text>
            <View style={{ width: 32 }} />
          </View>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
            <TextInput
              value={reviewNote}
              onChangeText={setReviewNote}
              placeholder="Optional review note (reason for rejection, etc.)"
              placeholderTextColor={T.ink400}
              style={s.noteInput}
              multiline
              testID="review-note"
            />
            {reviewing?.docs.map((d) => {
              const isImage = (d.data_url || "").startsWith("data:image");
              return (
                <View key={d.id} style={s.docCard} testID={`doc-${d.id}`}>
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                    <Text style={s.docLabel}>{DOC_LABELS[d.doc_type] || d.doc_type}</Text>
                    <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 3, backgroundColor: STATUS_STYLE[d.status]?.bg || T.ink100 }}>
                      <Text style={{ fontSize: 9, fontWeight: "900", color: STATUS_STYLE[d.status]?.fg || T.ink700, letterSpacing: 0.5 }}>{d.status.toUpperCase()}</Text>
                    </View>
                  </View>
                  {d.doc_number ? <Text style={s.docMeta}>ID/Number: {d.doc_number}</Text> : null}
                  {d.expires_at ? <Text style={s.docMeta}>Expires: {d.expires_at}</Text> : null}
                  {isImage ? (
                    <Image source={{ uri: d.data_url! }} style={s.docImg} resizeMode="cover" />
                  ) : (
                    <View style={[s.docImg, { alignItems: "center", justifyContent: "center", backgroundColor: T.ink100 }]}>
                      <Ionicons name="document" size={32} color={T.ink400} />
                      <Text style={{ color: T.ink500, marginTop: 4, fontSize: 12 }}>No image preview</Text>
                    </View>
                  )}
                  {d.status === "pending" ? (
                    <View style={s.docActions}>
                      <TouchableOpacity onPress={() => reviewing && actOnDoc(reviewing, d.id, "approve")} style={s.approveBtn} testID={`doc-approve-${d.id}`}>
                        <Ionicons name="checkmark" size={13} color="#fff" />
                        <Text style={s.approveTxt}>Approve doc</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => reviewing && actOnDoc(reviewing, d.id, "reject")} style={s.rejectBtn} testID={`doc-reject-${d.id}`}>
                        <Ionicons name="close" size={13} color={T.rose700} />
                        <Text style={s.rejectTxt}>Reject doc</Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </ScrollView>
        </View>
      </Modal>
    </AdminShell>
  );
}

const s = StyleSheet.create({
  title: { color: T.navy, fontSize: 22, fontWeight: "900" },
  subtitle: { color: T.ink500, fontSize: 13, marginBottom: 12 },
  filterRow: { flexDirection: "row", gap: 6, marginBottom: 12 },
  filterBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 100, backgroundColor: T.ink50, borderWidth: 1, borderColor: T.ink200 },
  filterBtnActive: { backgroundColor: T.navy, borderColor: T.navy },
  filterTxt: { color: T.ink700, fontWeight: "800", fontSize: 12 },
  err: { color: T.rose700, fontWeight: "700", marginBottom: 8, fontSize: 12 },
  empty: { color: T.ink500, textAlign: "center", paddingTop: 30, fontSize: 13 },
  card: { backgroundColor: "#fff", padding: 12, borderRadius: 10, borderWidth: 1, borderColor: T.ink200, marginBottom: 10 },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  name: { color: T.navy, fontWeight: "900", fontSize: 15 },
  meta: { color: T.ink500, fontSize: 11, marginTop: 2 },
  onlineDot: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 5, paddingVertical: 2, backgroundColor: T.emerald50, borderRadius: 4 },
  docRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: T.ink100 },
  docTxt: { color: T.ink500, fontSize: 11, fontWeight: "600" },
  actRow: { flexDirection: "row", gap: 6, marginTop: 10, flexWrap: "wrap" },
  reviewBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 100, borderWidth: 1, borderColor: T.ink200 },
  reviewTxt: { color: T.navy, fontWeight: "800", fontSize: 11 },
  approveBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 100, backgroundColor: T.emerald500 },
  approveTxt: { color: "#fff", fontWeight: "900", fontSize: 11 },
  rejectBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 100, borderWidth: 1, borderColor: T.rose600 },
  rejectTxt: { color: T.rose700, fontWeight: "900", fontSize: 11 },
  modalRoot: { flex: 1, backgroundColor: T.ink50 },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: T.ink200, backgroundColor: "#fff" },
  modalTitle: { color: T.navy, fontWeight: "900", fontSize: 15 },
  noteInput: { backgroundColor: "#fff", padding: 12, borderRadius: 10, borderWidth: 1, borderColor: T.ink200, minHeight: 60, textAlignVertical: "top", marginBottom: 12, color: T.navy, fontSize: 13 },
  docCard: { backgroundColor: "#fff", borderRadius: 10, padding: 12, borderWidth: 1, borderColor: T.ink200, marginBottom: 10 },
  docLabel: { color: T.navy, fontWeight: "900", fontSize: 14 },
  docMeta: { color: T.ink500, fontSize: 11, marginTop: 4 },
  docImg: { width: "100%", height: 200, borderRadius: 8, marginTop: 10, backgroundColor: T.ink100 },
  docActions: { flexDirection: "row", gap: 8, marginTop: 10 },
});

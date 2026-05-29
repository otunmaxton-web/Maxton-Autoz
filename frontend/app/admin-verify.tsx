import { useEffect, useState, useCallback } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Image, FlatList, ActivityIndicator, Alert, TextInput, Modal } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, colors } from "@/src/api";

const DOC_LABELS: any = {
  nin: "🪪 NIN",
  drivers_license: "🚘 Driver's License",
  vehicle_registration: "📄 Vehicle Registration",
  insurance: "🛡️ Insurance",
  vehicle_photo: "📸 Vehicle Photo",
};

export default function AdminVerify() {
  const router = useRouter();
  const [pending, setPending] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<any>(null);
  const [docs, setDocs] = useState<any[]>([]);
  const [docLoading, setDocLoading] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<any>(null);
  const [rejectReason, setRejectReason] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.get("/admin/pending-providers");
      setPending(r.data.providers);
    } catch (e: any) {
      Alert.alert("Error", e?.response?.data?.detail || "Failed to load");
    }
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const openProvider = async (p: any) => {
    setSelected(p);
    setDocLoading(true);
    try {
      const r = await api.get(`/admin/provider/${p.user_id}/documents`);
      setDocs(r.data.documents);
    } catch (e) {}
    setDocLoading(false);
  };

  const decide = async (decision: "approved" | "rejected") => {
    if (!selected) return;
    if (decision === "rejected" && !rejectReason.trim()) {
      Alert.alert("Reason required", "Please provide a rejection reason.");
      return;
    }
    try {
      await api.post("/admin/verify-provider", {
        provider_id: selected.user_id,
        decision,
        reason: decision === "rejected" ? rejectReason : "",
      });
      Alert.alert(decision === "approved" ? "Approved ✓" : "Rejected", `${selected.name} has been ${decision}.`);
      setSelected(null);
      setDocs([]);
      setRejectReason("");
      load();
    } catch (e: any) {
      Alert.alert("Error", e?.response?.data?.detail || "Failed");
    }
  };

  if (loading) return <View style={styles.c}><ActivityIndicator color={colors.primary} style={{ marginTop: 80 }} /></View>;

  // Provider detail view
  if (selected) {
    return (
      <SafeAreaView style={styles.c} testID="admin-verify-detail">
        <ScrollView contentContainerStyle={{ padding: 20 }}>
          <TouchableOpacity onPress={() => { setSelected(null); setDocs([]); setRejectReason(""); }} testID="back-list">
            <Text style={{ color: colors.primary }}>← Back to list</Text>
          </TouchableOpacity>
          <Text style={styles.h1}>{selected.name}</Text>
          <Text style={styles.sub}>{selected.email} · {selected.phone || "no phone"}</Text>
          <Text style={styles.sub}>Vehicle: {selected.vehicle_type || "—"} · Status: {selected.verification_status || "not_started"}</Text>

          {docLoading ? <ActivityIndicator color={colors.primary} style={{ marginTop: 30 }} /> : (
            docs.length === 0 ? <Text style={styles.empty}>No documents uploaded yet.</Text> : docs.map((d, i) => (
              <View key={i} style={styles.docRow} testID={`doc-row-${d.doc_type}`}>
                <Text style={styles.docLabel}>{DOC_LABELS[d.doc_type] || d.doc_type}</Text>
                {d.doc_number && <Text style={styles.docNum}>Number: {d.doc_number}</Text>}
                {d.image_base64 && (
                  <TouchableOpacity onPress={() => setPreviewDoc(d)} testID={`preview-${d.doc_type}`}>
                    <Image source={{ uri: d.image_base64 }} style={styles.thumb} resizeMode="cover" />
                    <Text style={styles.tapHint}>Tap to enlarge</Text>
                  </TouchableOpacity>
                )}
                <View style={[styles.pill, { backgroundColor: d.status === "approved" ? colors.success : d.status === "rejected" ? colors.emergency : colors.warning }]}>
                  <Text style={styles.pillText}>{d.status}</Text>
                </View>
              </View>
            ))
          )}

          <Text style={styles.section}>DECISION</Text>
          <TextInput
            testID="reject-reason"
            style={styles.input}
            placeholder="Rejection reason (required if rejecting)"
            placeholderTextColor={colors.textDim}
            value={rejectReason}
            onChangeText={setRejectReason}
            multiline
          />
          <View style={{ flexDirection: "row", gap: 12, marginTop: 16 }}>
            <TouchableOpacity testID="reject-btn" style={[styles.btn, { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.emergency }]} onPress={() => decide("rejected")}>
              <Text style={{ color: colors.emergency, fontWeight: "800" }}>✗ REJECT</Text>
            </TouchableOpacity>
            <TouchableOpacity testID="approve-btn" style={[styles.btn, { backgroundColor: colors.success }]} onPress={() => decide("approved")}>
              <Text style={{ color: "#fff", fontWeight: "800" }}>✓ APPROVE</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>

        <Modal visible={!!previewDoc} transparent onRequestClose={() => setPreviewDoc(null)}>
          <TouchableOpacity style={styles.modalBg} onPress={() => setPreviewDoc(null)} activeOpacity={1}>
            {previewDoc && <Image source={{ uri: previewDoc.image_base64 }} style={styles.modalImg} resizeMode="contain" />}
            <Text style={styles.modalClose}>Tap anywhere to close</Text>
          </TouchableOpacity>
        </Modal>
      </SafeAreaView>
    );
  }

  // List view
  return (
    <SafeAreaView style={styles.c} testID="admin-verify-list">
      <View style={{ padding: 20 }}>
        <TouchableOpacity onPress={() => router.back()} testID="verify-back-admin">
          <Text style={{ color: colors.primary }}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.h1}>Pro Verifications</Text>
        <Text style={styles.sub}>{pending.length} provider{pending.length !== 1 ? "s" : ""} awaiting review</Text>
      </View>
      <FlatList
        data={pending}
        keyExtractor={i => i.user_id}
        contentContainerStyle={{ padding: 20, paddingTop: 0 }}
        ListEmptyComponent={<Text style={styles.empty}>🎉 No pending verifications. All caught up!</Text>}
        renderItem={({ item }) => (
          <TouchableOpacity testID={`pro-${item.user_id}`} style={styles.card} onPress={() => openProvider(item)}>
            <View style={styles.avatar}><Text style={{ color: "#000", fontWeight: "800", fontSize: 18 }}>{item.name?.charAt(0)}</Text></View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.meta}>{item.email}</Text>
              <Text style={styles.meta}>{item.vehicle_type || "Unknown vehicle"} · {item.doc_count} docs</Text>
            </View>
            <View style={[styles.statusPill, { backgroundColor: item.verification_status === "rejected" ? colors.emergency : colors.warning }]}>
              <Text style={styles.statusText}>{item.verification_status || "not started"}</Text>
            </View>
          </TouchableOpacity>
        )}
      />
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  h1: { color: "#fff", fontSize: 28, fontWeight: "900", marginTop: 16 },
  sub: { color: colors.textDim, fontSize: 13, marginTop: 4 },
  empty: { color: colors.textDim, textAlign: "center", marginTop: 60, paddingHorizontal: 20 },
  card: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, padding: 14, borderRadius: 14, marginBottom: 10, borderWidth: 1, borderColor: colors.border },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.warning, alignItems: "center", justifyContent: "center" },
  name: { color: "#fff", fontSize: 15, fontWeight: "700" },
  meta: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100 },
  statusText: { color: "#fff", fontSize: 10, fontWeight: "800", textTransform: "uppercase" },
  docRow: { backgroundColor: colors.surface, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.border, marginTop: 14 },
  docLabel: { color: "#fff", fontSize: 15, fontWeight: "700" },
  docNum: { color: colors.textDim, fontSize: 13, marginTop: 4 },
  thumb: { width: "100%", height: 180, borderRadius: 10, marginTop: 10, backgroundColor: "#000" },
  tapHint: { color: colors.primary, fontSize: 11, marginTop: 4, textAlign: "center" },
  pill: { alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100, marginTop: 8 },
  pillText: { color: "#fff", fontSize: 10, fontWeight: "800", textTransform: "uppercase" },
  section: { color: colors.textDim, fontSize: 11, fontWeight: "800", letterSpacing: 1.5, marginTop: 24, marginBottom: 8 },
  input: { backgroundColor: colors.surface, color: "#fff", padding: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.border, minHeight: 60 },
  btn: { flex: 1, height: 52, borderRadius: 100, alignItems: "center", justifyContent: "center" },
  modalBg: { flex: 1, backgroundColor: "rgba(0,0,0,0.95)", justifyContent: "center", alignItems: "center" },
  modalImg: { width: "95%", height: "85%" },
  modalClose: { color: "#fff", fontSize: 14, marginTop: 16 },
});

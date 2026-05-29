import { useEffect, useState, useCallback } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, TextInput, Alert, Image, ActivityIndicator, Platform } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { api, colors } from "@/src/api";

type DocType = "nin" | "drivers_license" | "vehicle_registration" | "insurance" | "vehicle_photo";

const DOCS: { key: DocType; label: string; icon: string; desc: string; needsNumber: boolean; numberLabel?: string; needsExpiry: boolean }[] = [
  { key: "nin", label: "NIN (National Identification Number)", icon: "🪪", desc: "11-digit NIN slip / card", needsNumber: true, numberLabel: "NIN (11 digits)", needsExpiry: false },
  { key: "drivers_license", label: "Driver's License", icon: "🚘", desc: "FRSC-issued license", needsNumber: true, numberLabel: "License Number", needsExpiry: true },
  { key: "vehicle_registration", label: "Vehicle Registration", icon: "📄", desc: "Proof of vehicle ownership", needsNumber: true, numberLabel: "Plate Number", needsExpiry: true },
  { key: "insurance", label: "Insurance Certificate", icon: "🛡️", desc: "Third-party or comprehensive", needsNumber: true, numberLabel: "Policy Number", needsExpiry: true },
  { key: "vehicle_photo", label: "Vehicle Photo (front)", icon: "📸", desc: "Clear photo of your tow/service vehicle", needsNumber: false, needsExpiry: false },
];

export default function Verification() {
  const router = useRouter();
  const [docs, setDocs] = useState<any[]>([]);
  const [status, setStatus] = useState<string>("not_started");
  const [reason, setReason] = useState<string>("");
  const [busy, setBusy] = useState<DocType | null>(null);
  const [numbers, setNumbers] = useState<Record<DocType, string>>({} as any);
  const [expiries, setExpiries] = useState<Record<DocType, string>>({} as any);

  const load = useCallback(async () => {
    try {
      const r = await api.get("/provider/documents");
      setDocs(r.data.documents);
      setStatus(r.data.verification_status);
      setReason(r.data.verification_reason || "");
      const n: any = {};
      const ex: any = {};
      for (const d of r.data.documents) {
        if (d.doc_number) n[d.doc_type] = d.doc_number;
        if (d.expires_at) ex[d.doc_type] = d.expires_at;
      }
      setNumbers(n);
      setExpiries(ex);
    } catch (e: any) {
      console.warn(e?.response?.data);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const pickAndUpload = async (docKey: DocType, requiresNumber: boolean) => {
    if (requiresNumber && !numbers[docKey]) {
      Alert.alert("Document number required", "Please enter the document number first.");
      return;
    }
    Alert.alert(
      "Upload document",
      "Choose source",
      [
        { text: "📷 Take Photo", onPress: () => doUpload(docKey, "camera") },
        { text: "🖼️ Choose from Gallery", onPress: () => doUpload(docKey, "library") },
        { text: "Cancel", style: "cancel" },
      ],
      { cancelable: true }
    );
  };

  const doUpload = async (docKey: DocType, source: "camera" | "library") => {
    const perm = source === "camera"
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Permission needed", `Allow ${source === "camera" ? "camera" : "photo"} access to upload documents.`);
      return;
    }
    const opts = {
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      base64: true,
      quality: 0.6,
      allowsEditing: true,
    };
    const res = source === "camera"
      ? await ImagePicker.launchCameraAsync(opts)
      : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled || !res.assets?.[0]?.base64) return;

    setBusy(docKey);
    try {
      const mime = res.assets[0].mimeType || "image/jpeg";
      const b64 = `data:${mime};base64,${res.assets[0].base64}`;
      await api.post("/provider/documents/upload", {
        doc_type: docKey,
        image_base64: b64,
        doc_number: numbers[docKey] || undefined,
      });
      Alert.alert("Uploaded ✓", "Document submitted for review. We'll verify within 24 hours.");
      load();
    } catch (e: any) {
      Alert.alert("Upload failed", e?.response?.data?.detail || "Try a smaller image (max 5MB)");
    }
    setBusy(null);
  };

  const docFor = (k: DocType) => docs.find(d => d.doc_type === k);

  const statusMeta: any = {
    not_started: { color: colors.textDim, label: "NOT STARTED", desc: "Upload your documents to get verified" },
    pending: { color: colors.warning, label: "⏳ UNDER REVIEW", desc: "We're verifying your documents. Usually within 24 hours." },
    approved: { color: colors.success, label: "✓ VERIFIED PRO", desc: "You're approved. Customers can now book you." },
    rejected: { color: colors.emergency, label: "✗ REJECTED", desc: reason || "Re-upload clearer documents." },
  };
  const sm = statusMeta[status] || statusMeta.not_started;

  return (
    <SafeAreaView style={styles.c} testID="verification-screen">
      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <TouchableOpacity onPress={() => router.back()} testID="verify-back"><Text style={{ color: colors.primary }}>← Back</Text></TouchableOpacity>
        <Text style={styles.h1}>Pro Verification</Text>
        <Text style={styles.sub}>Upload required Nigerian government documents to start accepting jobs.</Text>

        {/* Status banner */}
        <View style={[styles.statusBox, { borderColor: sm.color }]}>
          <Text style={[styles.statusLabel, { color: sm.color }]}>{sm.label}</Text>
          <Text style={styles.statusDesc}>{sm.desc}</Text>
        </View>

        {/* Document list */}
        {DOCS.map(d => {
          const uploaded = docFor(d.key);
          const isBusy = busy === d.key;
          return (
            <View key={d.key} style={styles.docCard} testID={`doc-${d.key}`}>
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
                <Text style={{ fontSize: 28 }}>{d.icon}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.docTitle}>{d.label}</Text>
                  <Text style={styles.docDesc}>{d.desc}</Text>
                </View>
                {uploaded && (
                  <View style={[styles.pill, { backgroundColor: uploaded.status === "approved" ? colors.success : uploaded.status === "rejected" ? colors.emergency : colors.warning }]}>
                    <Text style={styles.pillText}>{uploaded.status === "approved" ? "✓" : uploaded.status === "rejected" ? "✗" : "⏳"} {uploaded.status}</Text>
                  </View>
                )}
              </View>

              {d.needsNumber && (
                <TextInput
                  testID={`num-${d.key}`}
                  style={styles.input}
                  placeholder={d.numberLabel}
                  placeholderTextColor={colors.textDim}
                  value={numbers[d.key] || ""}
                  onChangeText={t => setNumbers(p => ({ ...p, [d.key]: t }))}
                  autoCapitalize="characters"
                  editable={!uploaded || uploaded.status === "rejected"}
                />
              )}

              {d.needsExpiry && (
                <>
                  <TextInput
                    testID={`exp-${d.key}`}
                    style={styles.input}
                    placeholder="Expiry date (YYYY-MM-DD)"
                    placeholderTextColor={colors.textDim}
                    value={expiries[d.key] || ""}
                    onChangeText={t => setExpiries(p => ({ ...p, [d.key]: t }))}
                  />
                  {uploaded?.expires_at && (() => {
                    const days = Math.ceil((new Date(uploaded.expires_at).getTime() - Date.now()) / (1000*60*60*24));
                    const warn = days >= 0 && days <= 30;
                    const expired = days < 0;
                    return (
                      <Text style={{ color: expired ? colors.emergency : warn ? colors.warning : colors.success, fontSize: 12, marginTop: 6, fontWeight: "700" }}>
                        {expired ? `⚠️ EXPIRED ${-days} days ago` : warn ? `⏰ Expires in ${days} days — renew soon` : `✓ Valid for ${days} days`}
                      </Text>
                    );
                  })()}
                </>
              )}

              <TouchableOpacity
                testID={`upload-${d.key}`}
                style={[styles.uploadBtn, uploaded && uploaded.status === "approved" && { opacity: 0.5 }]}
                onPress={() => pickAndUpload(d.key, d.needsNumber)}
                disabled={isBusy || (uploaded && uploaded.status === "approved")}
              >
                {isBusy ? <ActivityIndicator color="#fff" /> : (
                  <Text style={styles.uploadText}>
                    {uploaded ? (uploaded.status === "approved" ? "✓ APPROVED" : "RE-UPLOAD") : "📤 UPLOAD PHOTO"}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          );
        })}

        <View style={styles.tipBox}>
          <Text style={{ color: colors.warning, fontWeight: "800", fontSize: 12, letterSpacing: 1 }}>🔒 DATA SECURITY</Text>
          <Text style={{ color: "#fff", fontSize: 13, marginTop: 6, lineHeight: 19 }}>
            Your documents are encrypted, stored securely, and only viewed by Maxton's verification team. We comply with Nigeria's NDPA regulations.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  h1: { color: "#fff", fontSize: 28, fontWeight: "900", marginTop: 16 },
  sub: { color: colors.textDim, fontSize: 14, marginTop: 6, marginBottom: 16 },
  statusBox: { padding: 16, borderRadius: 16, borderWidth: 2, marginBottom: 16, backgroundColor: colors.surface },
  statusLabel: { fontSize: 16, fontWeight: "900", letterSpacing: 1 },
  statusDesc: { color: colors.textDim, fontSize: 13, marginTop: 6 },
  docCard: { backgroundColor: colors.surface, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.border, marginBottom: 12 },
  docTitle: { color: "#fff", fontSize: 15, fontWeight: "700" },
  docDesc: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100 },
  pillText: { color: "#fff", fontSize: 10, fontWeight: "800", textTransform: "uppercase" },
  input: { backgroundColor: colors.bg, color: "#fff", padding: 12, borderRadius: 10, marginTop: 12, borderWidth: 1, borderColor: colors.border, fontSize: 14 },
  uploadBtn: { backgroundColor: colors.primary, height: 44, borderRadius: 100, alignItems: "center", justifyContent: "center", marginTop: 12 },
  uploadText: { color: "#fff", fontWeight: "800", letterSpacing: 0.8, fontSize: 13 },
  tipBox: { marginTop: 16, padding: 16, borderRadius: 16, borderLeftWidth: 4, borderLeftColor: colors.warning, backgroundColor: colors.surface, marginBottom: 30 },
});

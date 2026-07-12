import { useEffect, useState, useCallback, useMemo } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  Alert,
  ActivityIndicator,
  Platform,
  RefreshControl,
  KeyboardAvoidingView,
} from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { colors } from "@/src/api";
import { Pro } from "@/src/services/website";

type DocType = "nin" | "drivers_license" | "vehicle_registration" | "insurance" | "vehicle_photo";

type DocSpec = {
  key: DocType;
  label: string;
  icon: keyof typeof import("@expo/vector-icons/build/Ionicons").default.glyphMap;
  desc: string;
  needsNumber: boolean;
  numberLabel?: string;
  needsExpiry: boolean;
};

const DOCS: DocSpec[] = [
  { key: "nin", label: "National ID (NIN)", icon: "card-outline", desc: "11-digit NIN slip or card", needsNumber: true, numberLabel: "NIN (11 digits)", needsExpiry: false },
  { key: "drivers_license", label: "Driver's License", icon: "id-card-outline", desc: "FRSC-issued license", needsNumber: true, numberLabel: "License number", needsExpiry: true },
  { key: "vehicle_registration", label: "Vehicle Registration", icon: "document-text-outline", desc: "Proof of vehicle ownership", needsNumber: true, numberLabel: "Plate number", needsExpiry: true },
  { key: "insurance", label: "Insurance Certificate", icon: "shield-checkmark-outline", desc: "Third-party or comprehensive", needsNumber: true, numberLabel: "Policy number", needsExpiry: true },
  { key: "vehicle_photo", label: "Vehicle Photo (front)", icon: "camera-outline", desc: "Clear photo of your service vehicle", needsNumber: false, needsExpiry: false },
];

const statusIconOf = (s?: string): { name: keyof typeof import("@expo/vector-icons/build/Ionicons").default.glyphMap; color: string } => {
  if (s === "approved") return { name: "checkmark-circle", color: colors.success };
  if (s === "rejected") return { name: "close-circle", color: colors.emergency };
  if (s === "pending") return { name: "time", color: colors.primary };
  return { name: "ellipse-outline", color: colors.textMuted };
};

export default function Verification() {
  const router = useRouter();
  const [docs, setDocs] = useState<any[]>([]);
  const [status, setStatus] = useState<string>("not_started");
  const [reason, setReason] = useState<string>("");
  const [busy, setBusy] = useState<DocType | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [numbers, setNumbers] = useState<Record<DocType, string>>({} as any);
  const [expiries, setExpiries] = useState<Record<DocType, string>>({} as any);

  const load = useCallback(async () => {
    try {
      // Session B.2c hotfix — hit Netlify Postgres (auth-aware). The legacy
      // FastAPI /provider/documents endpoint returned "Missing or malformed
      // auth token" in the APK because it doesn't validate Netlify JWTs.
      const r = await Pro.listDocuments().catch(() => ({ documents: [], verification_status: "not_started", verification_reason: "" }));
      setDocs(r.documents || []);
      setStatus((r.verification_status as any) || "not_started");
      setReason(r.verification_reason || "");
      const n: any = {};
      const ex: any = {};
      for (const d of r.documents || []) {
        if (d.doc_number) n[d.doc_type] = d.doc_number;
        if (d.expires_at) ex[d.doc_type] = d.expires_at;
      }
      setNumbers(n);
      setExpiries(ex);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn("[verification] load failed", e);
    }
    setRefreshing(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const docFor = useCallback((k: DocType) => docs.find((d) => d.doc_type === k), [docs]);

  const progress = useMemo(() => {
    const approved = DOCS.filter((d) => docFor(d.key)?.status === "approved").length;
    return { approved, total: DOCS.length, percent: Math.round((approved / DOCS.length) * 100) };
  }, [docFor]);

  const pickAndUpload = async (docKey: DocType, requiresNumber: boolean) => {
    if (requiresNumber && !numbers[docKey]) {
      Alert.alert("Document number required", "Please enter the document number before uploading.");
      return;
    }
    Alert.alert(
      "Upload document",
      "Choose source",
      [
        { text: "Take photo", onPress: () => doUpload(docKey, "camera") },
        { text: "Choose from gallery", onPress: () => doUpload(docKey, "library") },
        { text: "Cancel", style: "cancel" },
      ],
      { cancelable: true },
    );
  };

  const doUpload = async (docKey: DocType, source: "camera" | "library") => {
    const perm = source === "camera"
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        "Permission needed",
        `Allow ${source === "camera" ? "camera" : "photo"} access in Settings to upload documents.`,
      );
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
      // Netlify Postgres — the same store the admin Verification Center reads.
      await Pro.uploadDocument({
        doc_type: docKey,
        image_base64: b64,
        doc_number: numbers[docKey] || undefined,
        expires_at: expiries[docKey] || undefined,
      });
      Alert.alert("Uploaded", "Document submitted. We'll verify within 24 hours.");
      load();
    } catch (e: any) {
      Alert.alert("Upload failed", e?.response?.data?.error || e?.response?.data?.detail || "Try a smaller image (max 5MB).");
    }
    setBusy(null);
  };

  const statusMeta = {
    not_started: { color: colors.textDim, icon: "ellipse-outline" as const, label: "Not started", desc: "Upload your documents to get verified" },
    pending: { color: colors.primary, icon: "time" as const, label: "Under review", desc: "We're verifying your documents — typically within 24 hours." },
    approved: { color: colors.success, icon: "checkmark-circle" as const, label: "Verified pro", desc: "You're approved. Customers can now book you." },
    rejected: { color: colors.emergency, icon: "close-circle" as const, label: "Rejected", desc: reason || "Re-upload clearer documents to retry verification." },
  } as const;
  const sm = (statusMeta as any)[status] || statusMeta.not_started;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID="verification-screen">
      {/* Hero */}
      <SafeAreaView edges={["top"]} style={styles.hero}>
        <View style={styles.heroTop}>
          <TouchableOpacity testID="nav-back" onPress={() => router.back()} style={styles.iconBtn} activeOpacity={0.7}>
            <Ionicons name="chevron-back" size={22} color="#fff" />
          </TouchableOpacity>
          <View style={styles.brandCircle}>
            <Ionicons name="shield-checkmark" size={18} color="#fff" />
          </View>
        </View>
        <Text style={styles.heroTitle}>Pro verification</Text>
        <Text style={styles.heroSub}>
          Upload Nigerian government documents to unlock jobs and start earning.
        </Text>

        {/* Progress */}
        <View style={styles.progressWrap}>
          <View style={styles.progressTop}>
            <Text style={styles.progressLabel}>
              {progress.approved}/{progress.total} documents approved
            </Text>
            <Text style={styles.progressPercent}>{progress.percent}%</Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progress.percent}%` }]} />
          </View>
        </View>
      </SafeAreaView>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={{ paddingTop: 20, paddingBottom: 60 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => { setRefreshing(true); load(); }}
              tintColor={colors.textDim}
            />
          }
        >
          {/* Overall status banner */}
          <Text style={styles.sectionTitle}>STATUS</Text>
          <View style={styles.outerWrap}>
            <View style={styles.statusCard}>
              <View style={[styles.statusIcon, { backgroundColor: `${sm.color}1A` }]}>
                <Ionicons name={sm.icon as any} size={22} color={sm.color} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.statusLabel, { color: sm.color }]}>{sm.label.toUpperCase()}</Text>
                <Text style={styles.statusDesc}>{sm.desc}</Text>
              </View>
            </View>
          </View>

          {/* Document list */}
          <Text style={styles.sectionTitle}>REQUIRED DOCUMENTS</Text>
          <View style={styles.outerWrap}>
            {DOCS.map((d, idx) => {
              const uploaded = docFor(d.key);
              const isBusy = busy === d.key;
              const approved = uploaded?.status === "approved";
              const sIcon = statusIconOf(uploaded?.status);

              // Expiry meta
              let expiryInfo: { color: string; text: string } | null = null;
              if (uploaded?.expires_at) {
                const days = Math.ceil((new Date(uploaded.expires_at).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
                if (days < 0) expiryInfo = { color: colors.emergency, text: `Expired ${-days}d ago — re-upload` };
                else if (days <= 30) expiryInfo = { color: colors.primary, text: `Expires in ${days}d — renew soon` };
                else expiryInfo = { color: colors.success, text: `Valid for ${days}d` };
              }

              return (
                <View key={d.key} style={[styles.docCard, idx !== DOCS.length - 1 && { marginBottom: 12 }]} testID={`doc-${d.key}`}>
                  {/* Header */}
                  <View style={styles.docHeader}>
                    <View style={styles.docIcon}>
                      <Ionicons name={d.icon as any} size={20} color={colors.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.docTitle}>{d.label}</Text>
                      <Text style={styles.docDesc}>{d.desc}</Text>
                    </View>
                    {uploaded && (
                      <View style={[styles.statusPill, { backgroundColor: `${sIcon.color}1A` }]}>
                        <Ionicons name={sIcon.name} size={12} color={sIcon.color} />
                        <Text style={[styles.statusPillText, { color: sIcon.color }]}>
                          {uploaded.status}
                        </Text>
                      </View>
                    )}
                  </View>

                  {/* Inputs */}
                  {d.needsNumber && (
                    <View style={{ marginTop: 12 }}>
                      <Text style={styles.label}>{d.numberLabel?.toUpperCase()}</Text>
                      <TextInput
                        testID={`num-${d.key}`}
                        style={styles.input}
                        placeholder={d.numberLabel}
                        placeholderTextColor={colors.textMuted}
                        value={numbers[d.key] || ""}
                        onChangeText={(t) => setNumbers((p) => ({ ...p, [d.key]: t }))}
                        autoCapitalize="characters"
                        editable={!approved}
                      />
                    </View>
                  )}

                  {d.needsExpiry && (
                    <View style={{ marginTop: 10 }}>
                      <Text style={styles.label}>EXPIRY DATE</Text>
                      <TextInput
                        testID={`exp-${d.key}`}
                        style={styles.input}
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor={colors.textMuted}
                        value={expiries[d.key] || ""}
                        onChangeText={(t) => setExpiries((p) => ({ ...p, [d.key]: t }))}
                        editable={!approved}
                      />
                      {expiryInfo && (
                        <View style={styles.expiryRow}>
                          <View style={[styles.expiryDot, { backgroundColor: expiryInfo.color }]} />
                          <Text style={[styles.expiryText, { color: expiryInfo.color }]}>{expiryInfo.text}</Text>
                        </View>
                      )}
                    </View>
                  )}

                  {/* Upload button */}
                  <TouchableOpacity
                    testID={`upload-${d.key}`}
                    style={[
                      styles.uploadBtn,
                      approved && { backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.borderSoft },
                    ]}
                    onPress={() => pickAndUpload(d.key, d.needsNumber)}
                    disabled={isBusy || approved}
                    activeOpacity={0.85}
                  >
                    {isBusy ? (
                      <ActivityIndicator color={colors.onPrimary} />
                    ) : approved ? (
                      <>
                        <Ionicons name="checkmark-circle" size={18} color={colors.success} />
                        <Text style={[styles.uploadText, { color: colors.success }]}>Approved</Text>
                      </>
                    ) : (
                      <>
                        <Ionicons name={uploaded ? "refresh" : "cloud-upload-outline"} size={18} color={colors.onPrimary} />
                        <Text style={styles.uploadText}>{uploaded ? "Re-upload" : "Upload photo"}</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>

          {/* Security tip */}
          <View style={styles.outerWrap}>
            <View style={styles.tipCard}>
              <View style={styles.tipIcon}>
                <Ionicons name="lock-closed-outline" size={18} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.tipTitle}>DATA SECURITY</Text>
                <Text style={styles.tipDesc}>
                  {"Documents are encrypted, stored securely, and only reviewed by Maxton's verification team. Compliant with Nigeria's NDPA regulations."}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.trust}>
            <Ionicons name="shield-checkmark-outline" size={14} color={colors.textMuted} />
            <Text style={styles.trustText}>Most pros are verified within 24 hours · Insured payouts</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.primary, paddingHorizontal: 20, paddingBottom: 22 },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  brandCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitle: { color: "#fff", fontSize: 28, fontWeight: "900", letterSpacing: -0.6, marginTop: 18 },
  heroSub: { color: "rgba(255,255,255,0.78)", fontSize: 13, marginTop: 6, lineHeight: 18, maxWidth: 320 },

  progressWrap: { marginTop: 18 },
  progressTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  progressLabel: { color: "rgba(255,255,255,0.88)", fontSize: 12, fontWeight: "700" },
  progressPercent: { color: "#fff", fontSize: 13, fontWeight: "900", letterSpacing: 0.3 },
  progressTrack: { height: 6, borderRadius: 100, backgroundColor: "rgba(255,255,255,0.18)", overflow: "hidden" },
  progressFill: { height: "100%", backgroundColor: "#fff", borderRadius: 100 },

  sectionTitle: {
    color: colors.textDim,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.5,
    marginTop: 22,
    marginBottom: 10,
    marginHorizontal: 24,
  },
  outerWrap: { paddingHorizontal: 20 },

  // Status banner
  statusCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    padding: 14,
  },
  statusIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  statusLabel: { fontSize: 13, fontWeight: "900", letterSpacing: 1 },
  statusDesc: { color: colors.textDim, fontSize: 12, marginTop: 4, lineHeight: 17 },

  // Doc card
  docCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    padding: 14,
  },
  docHeader: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  docIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  docTitle: { color: colors.text, fontSize: 14, fontWeight: "800" },
  docDesc: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 100,
  },
  statusPillText: { fontSize: 10, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.5 },

  label: {
    color: colors.textDim,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.2,
    marginBottom: 6,
  },
  input: {
    backgroundColor: colors.surfaceAlt,
    color: colors.text,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === "ios" ? 12 : 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    fontSize: 14,
    fontWeight: "600",
  },
  expiryRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 },
  expiryDot: { width: 6, height: 6, borderRadius: 3 },
  expiryText: { fontSize: 11, fontWeight: "800" },

  uploadBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.primary,
    height: 46,
    borderRadius: 100,
    marginTop: 14,
  },
  uploadText: { color: colors.onPrimary, fontWeight: "800", fontSize: 13, letterSpacing: 0.3 },

  // Tip card
  tipCard: {
    flexDirection: "row",
    gap: 12,
    backgroundColor: colors.primarySoft,
    borderRadius: 16,
    padding: 14,
    marginTop: 8,
  },
  tipIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  tipTitle: { color: colors.primary, fontSize: 10, fontWeight: "900", letterSpacing: 1.5 },
  tipDesc: { color: colors.text, fontSize: 12, marginTop: 4, lineHeight: 17 },

  trust: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    marginTop: 22,
    paddingHorizontal: 20,
  },
  trustText: { color: colors.textMuted, fontSize: 11, letterSpacing: 0.3 },
});

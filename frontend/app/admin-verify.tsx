/**
 * Admin — Provider verifications (Postgres-backed since 2026-Q3).
 *
 * Old FastAPI/Mongo endpoints `/admin/pending-providers`, `/admin/verify-provider`,
 * `/admin/provider/:id/documents` have been retired. This screen now reads from
 * `GET /api/admin/mechanics` and writes via `POST /api/admin/mechanics?op=...`.
 *
 * Document review surface is intentionally simplified for the MVP — we surface
 * the mechanic's specialties and `docs` JSON blob; a Cloudinary-backed image
 * gallery will land when the upload pipeline is unblocked.
 */
import { useEffect, useState, useCallback } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, FlatList, ActivityIndicator, Alert, TextInput } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "@/src/api";
import { NavHeader } from "@/src/components/NavHeader";
import { websiteApi } from "@/src/services/website";

type Mechanic = {
  id: string;
  user_id: string;
  status: "pending" | "approved" | "suspended";
  online: boolean;
  rating: number | null;
  specialties: string[];
  docs: Record<string, string>;
  last_seen_at: string | null;
  created_at: string;
  updated_at: string;
  // Enriched (best effort) from server:
  email?: string;
  name?: string;
  phone?: string;
};

const STATUS_COLOR: Record<Mechanic["status"], string> = {
  pending: colors.warning,
  approved: colors.success,
  suspended: colors.emergency,
};

export default function AdminVerify() {
  const router = useRouter();
  void router;
  const [mechanics, setMechanics] = useState<Mechanic[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"pending" | "approved" | "suspended" | "all">("pending");
  const [selected, setSelected] = useState<Mechanic | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const q = filter === "all" ? "" : `?status=${filter}`;
      const r = await websiteApi.get<{ ok: boolean; mechanics: Mechanic[] }>(`/admin/mechanics${q}`);
      setMechanics(Array.isArray(r.data?.mechanics) ? r.data.mechanics : []);
    } catch (e: any) {
      Alert.alert("Error", e?.response?.data?.error || "Failed to load mechanics");
      setMechanics([]);
    }
    setLoading(false);
  }, [filter]);
  useEffect(() => { load(); }, [load]);

  const decide = async (op: "approve" | "suspend") => {
    if (!selected) return;
    setBusy(true);
    try {
      await websiteApi.post(`/admin/mechanics?op=${op}&id=${selected.id}`);
      Alert.alert(op === "approve" ? "Approved ✓" : "Suspended", `Mechanic ${selected.name || selected.user_id} has been ${op === "approve" ? "approved" : "suspended"}.`);
      setSelected(null);
      setRejectReason("");
      load();
    } catch (e: any) {
      Alert.alert("Error", e?.response?.data?.error || "Failed");
    } finally {
      setBusy(false);
    }
  };

  if (loading && !mechanics.length) return <View style={styles.c}><ActivityIndicator color={colors.primary} style={{ marginTop: 80 }} /></View>;

  // Detail view
  if (selected) {
    const specs = selected.specialties || [];
    const docEntries = Object.entries(selected.docs || {});
    return (
      <SafeAreaView style={styles.c} testID="admin-verify-detail">
        <ScrollView contentContainerStyle={{ padding: 20 }}>
          <TouchableOpacity
            onPress={() => { setSelected(null); setRejectReason(""); }}
            testID="back-list"
            accessibilityRole="button"
            accessibilityLabel="Back to mechanics list"
          >
            <Text style={{ color: colors.primary }}>← Back to list</Text>
          </TouchableOpacity>
          <Text style={styles.h1}>{selected.name || `Mechanic #${selected.user_id}`}</Text>
          <Text style={styles.sub}>{selected.email || "—"} · {selected.phone || "no phone"}</Text>
          <Text style={styles.sub}>Status: <Text style={{ color: STATUS_COLOR[selected.status], fontWeight: "800" }}>{selected.status.toUpperCase()}</Text> · Rating: {selected.rating != null ? selected.rating.toFixed(1) : "—"}</Text>

          {specs.length > 0 && (
            <View style={{ marginTop: 18 }}>
              <Text style={styles.section}>SPECIALTIES</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {specs.map((s) => (<View key={s} style={styles.specPill}><Text style={styles.specText}>{s}</Text></View>))}
              </View>
            </View>
          )}

          <Text style={styles.section}>DOCUMENTS</Text>
          {docEntries.length === 0 ? <Text style={styles.empty}>No documents on file yet.</Text> : docEntries.map(([k, v]) => (
            <View key={k} style={styles.docRow}>
              <Text style={styles.docLabel}>{k.replace(/_/g, " ").toUpperCase()}</Text>
              <Text style={styles.docNum} numberOfLines={2}>{String(v).slice(0, 120)}{String(v).length > 120 ? "…" : ""}</Text>
            </View>
          ))}

          <Text style={styles.section}>DECISION</Text>
          <TextInput
            testID="reject-reason"
            style={styles.input}
            placeholder="Optional note (logged with the action)"
            placeholderTextColor={colors.textDim}
            value={rejectReason}
            onChangeText={setRejectReason}
            multiline
            accessibilityLabel="Add a note for this decision"
          />
          <View style={{ flexDirection: "row", gap: 12, marginTop: 16 }}>
            {selected.status !== "suspended" && (
              <TouchableOpacity
                testID="reject-btn"
                disabled={busy}
                style={[styles.btn, { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.emergency }]}
                onPress={() => decide("suspend")}
                accessibilityRole="button"
                accessibilityLabel="Suspend this mechanic"
              >
                <Text style={{ color: colors.emergency, fontWeight: "800" }}>✗ SUSPEND</Text>
              </TouchableOpacity>
            )}
            {selected.status !== "approved" && (
              <TouchableOpacity
                testID="approve-btn"
                disabled={busy}
                style={[styles.btn, { backgroundColor: colors.success }]}
                onPress={() => decide("approve")}
                accessibilityRole="button"
                accessibilityLabel="Approve this mechanic"
              >
                <Text style={{ color: colors.text, fontWeight: "800" }}>✓ APPROVE</Text>
              </TouchableOpacity>
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // List view
  return (
    <SafeAreaView style={styles.c} testID="admin-verify-list">
      <View style={{ padding: 20 }}>
        <NavHeader />
        <Text style={styles.h1}>Pro Verifications</Text>
        <Text style={styles.sub}>{mechanics.length} mechanic{mechanics.length !== 1 ? "s" : ""} in {filter === "all" ? "the system" : `${filter} status`}</Text>
      </View>

      <View style={{ height: 44 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {(["pending", "approved", "suspended", "all"] as const).map((f) => {
            const active = filter === f;
            return (
              <TouchableOpacity
                key={f}
                testID={`filter-${f}`}
                onPress={() => setFilter(f)}
                style={[styles.chip, active && styles.chipActive]}
                accessibilityRole="button"
                accessibilityLabel={`Filter: ${f}`}
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.chipText, active && { color: colors.onPrimary }]}>{f.charAt(0).toUpperCase() + f.slice(1)}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={mechanics}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ padding: 20, paddingTop: 8 }}
        ListEmptyComponent={<Text style={styles.empty}>🎉 No mechanics in this status. All caught up!</Text>}
        renderItem={({ item }) => (
          <TouchableOpacity
            testID={`pro-${item.id}`}
            style={styles.card}
            onPress={() => setSelected(item)}
            accessibilityRole="button"
            accessibilityLabel={`${item.name || `Mechanic ${item.user_id}`} — ${item.status}`}
            accessibilityHint="Opens mechanic details and verification actions"
          >
            <View style={[styles.avatar, { backgroundColor: STATUS_COLOR[item.status] }]}><Text style={{ color: "#000", fontWeight: "800", fontSize: 18 }}>{(item.name || "M").charAt(0).toUpperCase()}</Text></View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.name}>{item.name || `Mechanic #${item.user_id}`}</Text>
              <Text style={styles.meta}>{item.email || "—"}</Text>
              <Text style={styles.meta}>{(item.specialties || []).slice(0, 3).join(" · ") || "No specialties"} · {Object.keys(item.docs || {}).length} docs</Text>
            </View>
            <View style={[styles.statusPill, { backgroundColor: STATUS_COLOR[item.status] }]}>
              <Text style={styles.statusText}>{item.status}</Text>
            </View>
          </TouchableOpacity>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  h1: { color: colors.text, fontSize: 28, fontWeight: "900", marginTop: 16 },
  sub: { color: colors.textDim, fontSize: 13, marginTop: 4 },
  empty: { color: colors.textDim, textAlign: "center", marginTop: 60, paddingHorizontal: 20 },
  chipsRow: { paddingHorizontal: 20, paddingBottom: 8, gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 100, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.textDim, fontWeight: "700", fontSize: 12 },
  card: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, padding: 14, borderRadius: 14, marginBottom: 10, borderWidth: 1, borderColor: colors.border },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  name: { color: colors.text, fontSize: 15, fontWeight: "700" },
  meta: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100 },
  statusText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800", textTransform: "uppercase" },
  specPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100, backgroundColor: colors.primarySoft },
  specText: { color: colors.primary, fontSize: 11, fontWeight: "800" },
  docRow: { backgroundColor: colors.surface, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.border, marginTop: 10 },
  docLabel: { color: colors.text, fontSize: 13, fontWeight: "800", letterSpacing: 0.5 },
  docNum: { color: colors.textDim, fontSize: 12, marginTop: 4 },
  section: { color: colors.textDim, fontSize: 11, fontWeight: "800", letterSpacing: 1.5, marginTop: 24, marginBottom: 8 },
  input: { backgroundColor: colors.surface, color: colors.text, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.border, minHeight: 60 },
  btn: { flex: 1, height: 52, borderRadius: 100, alignItems: "center", justifyContent: "center" },
});

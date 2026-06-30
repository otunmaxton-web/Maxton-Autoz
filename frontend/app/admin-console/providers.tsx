/**
 * Admin — Providers / Mechanics (1:1 port of /admin/mechanics on website).
 *
 * Endpoint: GET /api/admin/mechanics, PATCH /api/admin/mechanics/:id
 * Functions: View, Approve, Reject, Toggle Active, View Skills.
 */
import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, RefreshControl, Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AdminShell, { ADMIN_THEME as T } from "@/src/components/AdminShell";
import { websiteApi } from "@/src/services/website";

type Provider = {
  id: string;
  user_id: string;
  name: string;
  email: string;
  phone: string;
  specialties: string[];
  status: "pending" | "approved" | "rejected" | "suspended";
  active: boolean;
  rating?: number;
  jobs_completed?: number;
  created_at: string;
};

export default function AdminProviders() {
  const [rows, setRows] = useState<Provider[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState("");
  const [busyId, setBusyId] = useState("");

  const load = useCallback(async () => {
    setErr("");
    try {
      const r = await websiteApi.get("/admin/mechanics");
      setRows(Array.isArray(r.data?.mechanics) ? r.data.mechanics : Array.isArray(r.data?.providers) ? r.data.providers : []);
    } catch (e: any) {
      setErr(e?.response?.data?.error || "Failed to load providers.");
    } finally {
      setLoading(false); setRefreshing(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const updateStatus = (p: Provider, status: Provider["status"]) => {
    Alert.alert(`${status[0].toUpperCase()}${status.slice(1)} provider?`, p.email, [
      { text: "Cancel" },
      { text: "Confirm", onPress: async () => {
        setBusyId(p.id);
        try {
          await websiteApi.patch(`/admin/mechanics/${p.id}`, { status });
          setRows((cur) => cur.map((x) => x.id === p.id ? { ...x, status } : x));
        } catch (e: any) {
          Alert.alert("Failed", e?.response?.data?.error || "Network error.");
        } finally {
          setBusyId("");
        }
      } },
    ]);
  };

  return (
    <AdminShell refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={T.navy} />}>
      <View style={s.head}>
        <Text style={s.h1}>Providers.</Text>
        <Text style={s.sub}>Approve, reject and manage service providers.</Text>
      </View>
      {err ? <View style={s.err}><Ionicons name="alert-circle" size={14} color={T.rose700} /><Text style={s.errText}>{err}</Text></View> : null}
      {loading ? <View style={{ paddingTop: 32, alignItems: "center" }}><ActivityIndicator color={T.navy} /></View> :
        rows.length === 0 ? <View style={s.empty}><Ionicons name="construct-outline" size={42} color={T.ink400} /><Text style={s.emptyTitle}>No providers yet</Text><Text style={s.emptySub}>Providers will appear here when they register.</Text></View> :
        <View style={{ gap: 10 }}>
          {rows.map((p) => (
            <View key={p.id} style={s.card}>
              <View style={s.cardHead}>
                <View style={{ flex: 1 }}>
                  <Text style={s.cardName}>{p.name || p.email}</Text>
                  <Text style={s.cardSub}>{p.email}{p.phone ? ` · ${p.phone}` : ""}</Text>
                </View>
                <View style={[s.statusPill, p.status === "approved" ? s.pillEmerald : p.status === "rejected" || p.status === "suspended" ? s.pillRose : s.pillAmber]}>
                  <Text style={[s.statusText, p.status === "approved" ? s.textEmerald : p.status === "rejected" || p.status === "suspended" ? s.textRose : s.textAmber]}>{p.status.toUpperCase()}</Text>
                </View>
              </View>
              {p.specialties && p.specialties.length > 0 && (
                <View style={s.skillsRow}>
                  {p.specialties.slice(0, 6).map((sp) => (<View key={sp} style={s.skillChip}><Text style={s.skillText}>{sp}</Text></View>))}
                  {p.specialties.length > 6 && <Text style={s.skillMore}>+{p.specialties.length - 6}</Text>}
                </View>
              )}
              <View style={s.metaRow}>
                {p.rating != null && <Text style={s.meta}><Ionicons name="star" size={11} color={T.gold} /> {p.rating.toFixed(1)}</Text>}
                {p.jobs_completed != null && <Text style={s.meta}><Ionicons name="checkmark-circle-outline" size={11} color={T.emerald500} /> {p.jobs_completed} jobs</Text>}
              </View>
              <View style={s.actions}>
                {p.status !== "approved" && (
                  <TouchableOpacity disabled={busyId === p.id} onPress={() => updateStatus(p, "approved")} style={[s.btn, s.btnApprove]}>
                    <Ionicons name="checkmark" size={13} color={T.white} />
                    <Text style={s.btnTextOn}>Approve</Text>
                  </TouchableOpacity>
                )}
                {p.status !== "rejected" && (
                  <TouchableOpacity disabled={busyId === p.id} onPress={() => updateStatus(p, "rejected")} style={[s.btn, s.btnReject]}>
                    <Ionicons name="close" size={13} color={T.rose700} />
                    <Text style={[s.btnText, { color: T.rose700 }]}>Reject</Text>
                  </TouchableOpacity>
                )}
                {p.status === "approved" && (
                  <TouchableOpacity disabled={busyId === p.id} onPress={() => updateStatus(p, "suspended")} style={[s.btn, s.btnSuspend]}>
                    <Ionicons name="pause" size={13} color={T.navy} />
                    <Text style={s.btnText}>Suspend</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ))}
        </View>
      }
    </AdminShell>
  );
}

const s = StyleSheet.create({
  head: { marginBottom: 14 },
  h1: { fontSize: 22, fontWeight: "900", color: T.ink900, letterSpacing: -0.6 },
  sub: { fontSize: 12, color: T.ink500, marginTop: 3 },
  err: { flexDirection: "row", gap: 6, alignItems: "center", padding: 10, marginBottom: 10, borderRadius: 10, backgroundColor: T.rose50 },
  errText: { color: T.rose700, fontSize: 12 },
  empty: { alignItems: "center", paddingVertical: 36, gap: 8 },
  emptyTitle: { color: T.ink900, fontSize: 14, fontWeight: "800" },
  emptySub: { color: T.ink500, fontSize: 12, textAlign: "center" },
  card: { padding: 14, borderRadius: 14, backgroundColor: T.white, borderWidth: 1, borderColor: T.ink200, gap: 10 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  cardName: { color: T.ink900, fontSize: 14, fontWeight: "900" },
  cardSub: { color: T.ink500, fontSize: 11.5, marginTop: 2 },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 100 },
  pillEmerald: { backgroundColor: T.emerald50 },
  pillRose: { backgroundColor: T.rose50 },
  pillAmber: { backgroundColor: T.amber100 },
  statusText: { fontSize: 9, fontWeight: "900", letterSpacing: 1.2 },
  textEmerald: { color: T.emerald700 },
  textRose: { color: T.rose700 },
  textAmber: { color: T.amber800 },
  skillsRow: { flexDirection: "row", flexWrap: "wrap", gap: 5 },
  skillChip: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 100, backgroundColor: T.ink100 },
  skillText: { color: T.navy, fontSize: 10.5, fontWeight: "800" },
  skillMore: { color: T.ink500, fontSize: 11, fontWeight: "800", paddingHorizontal: 4, paddingTop: 4 },
  metaRow: { flexDirection: "row", gap: 10 },
  meta: { color: T.ink500, fontSize: 11, fontWeight: "700" },
  actions: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  btn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 100, borderWidth: 1, borderColor: T.ink200 },
  btnApprove: { backgroundColor: T.navy, borderColor: T.navy },
  btnReject: { backgroundColor: T.rose50, borderColor: T.rose200 },
  btnSuspend: { backgroundColor: T.ink100 },
  btnText: { color: T.navy, fontSize: 11, fontWeight: "900" },
  btnTextOn: { color: T.white, fontSize: 11, fontWeight: "900" },
});

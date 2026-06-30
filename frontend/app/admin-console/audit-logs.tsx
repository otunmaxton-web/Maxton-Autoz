/**
 * Admin — Audit Logs (sign-in trail from /api/admin/logins).
 *
 * Surfaces who signed in, when, from where (IP + UA).
 */
import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ActivityIndicator, RefreshControl,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AdminShell, { ADMIN_THEME as T } from "@/src/components/AdminShell";
import { websiteApi } from "@/src/services/website";

type Row = { id: string; email: string; name: string; ip: string; user_agent: string; at: string };

export default function AdminAuditLogs() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    setErr("");
    try {
      const r = await websiteApi.get("/admin/logins?limit=50");
      setRows(Array.isArray(r.data?.logins) ? r.data.logins : []);
    } catch (e: any) {
      setErr(e?.response?.data?.error || "Failed to load audit logs.");
    } finally { setLoading(false); setRefreshing(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <AdminShell refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={T.navy} />}>
      <View style={s.head}>
        <Text style={s.h1}>Audit Logs.</Text>
        <Text style={s.sub}>Recent admin sign-ins (last 50).</Text>
      </View>
      {err ? <View style={s.err}><Ionicons name="alert-circle" size={14} color={T.rose700} /><Text style={s.errText}>{err}</Text></View> : null}
      {loading ? <View style={{ paddingTop: 32, alignItems: "center" }}><ActivityIndicator color={T.navy} /></View> :
        rows.length === 0 ? <View style={s.empty}><Ionicons name="receipt-outline" size={42} color={T.ink400} /><Text style={s.emptyTitle}>No audit events yet</Text></View> :
        <View style={s.list}>
          {rows.map((r) => (
            <View key={r.id} style={s.row}>
              <View style={s.icon}><Ionicons name="log-in-outline" size={14} color={T.navy} /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.name} numberOfLines={1}>{r.name || r.email}</Text>
                <Text style={s.meta} numberOfLines={1}>{r.email} · {r.ip || "unknown ip"}</Text>
                <Text style={s.ua} numberOfLines={1}>{shortAgent(r.user_agent)}</Text>
              </View>
              <Text style={s.time}>{relTime(r.at)}</Text>
            </View>
          ))}
        </View>
      }
    </AdminShell>
  );
}

function relTime(iso: string) {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60); if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60); if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24); return `${d}d`;
}
function shortAgent(ua: string) {
  if (!ua) return "—";
  const m = ua.match(/(Edg|Chrome|Firefox|Safari)\/[\d.]+/);
  const os = ua.match(/\(([^)]+)\)/);
  return `${m ? m[0].split("/")[0] : "Unknown"}${os ? " · " + os[1].split(";")[0] : ""}`;
}

const s = StyleSheet.create({
  head: { marginBottom: 14 },
  h1: { fontSize: 22, fontWeight: "900", color: T.ink900, letterSpacing: -0.6 },
  sub: { fontSize: 12, color: T.ink500, marginTop: 3 },
  err: { flexDirection: "row", gap: 6, alignItems: "center", padding: 10, marginBottom: 10, borderRadius: 10, backgroundColor: T.rose50 },
  errText: { color: T.rose700, fontSize: 12 },
  empty: { alignItems: "center", paddingVertical: 36, gap: 8 },
  emptyTitle: { color: T.ink900, fontSize: 14, fontWeight: "800" },
  list: { borderRadius: 14, backgroundColor: T.white, borderWidth: 1, borderColor: T.ink200, paddingHorizontal: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 11, borderTopWidth: 1, borderTopColor: T.ink100 },
  icon: { width: 30, height: 30, borderRadius: 8, backgroundColor: T.ink100, alignItems: "center", justifyContent: "center" },
  name: { color: T.navy, fontSize: 13, fontWeight: "900" },
  meta: { color: T.ink500, fontSize: 11, marginTop: 1 },
  ua: { color: T.ink500, fontSize: 10, marginTop: 1, fontStyle: "italic" },
  time: { color: T.ink500, fontSize: 11, fontWeight: "800" },
});

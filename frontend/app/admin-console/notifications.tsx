/**
 * Admin — Notifications center.
 *
 * Surfaces operational signals from existing endpoints:
 *   • Pending bookings count (from /api/admin/stats)
 *   • New quotes count (from /api/admin/stats)
 *   • Recent admin sign-ins (from /api/admin/logins)
 *
 * A dedicated /api/admin/notifications stream is on the roadmap; this view
 * aggregates the next best thing today.
 */
import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, RefreshControl,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import AdminShell, { ADMIN_THEME as T } from "@/src/components/AdminShell";
import { websiteApi } from "@/src/services/website";

type Login = { id: string; email: string; name: string; at: string };

export default function AdminNotifications() {
  const router = useRouter();
  const [pendingBookings, setPendingBookings] = useState(0);
  const [newQuotes, setNewQuotes] = useState(0);
  const [logins, setLogins] = useState<Login[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [stats, log] = await Promise.all([
        websiteApi.get("/admin/stats").catch(() => ({ data: {} })),
        websiteApi.get("/admin/logins?limit=8").catch(() => ({ data: {} })),
      ]);
      const c = stats.data?.counts || {};
      setPendingBookings(Number(c.pending_bookings || 0));
      setNewQuotes(Number(c.new_quotes || 0));
      setLogins(Array.isArray(log.data?.logins) ? log.data.logins : []);
    } catch {} finally {
      setLoading(false); setRefreshing(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <AdminShell refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={T.navy} />}>
      <View style={s.head}>
        <Text style={s.h1}>Notifications.</Text>
        <Text style={s.sub}>Live signals from the platform.</Text>
      </View>
      {loading ? <View style={{ paddingTop: 28, alignItems: "center" }}><ActivityIndicator color={T.navy} /></View> :
        <View style={{ gap: 10 }}>
          {pendingBookings > 0 && (
            <NotifRow icon="calendar" tint={T.amber100} fg={T.amber800} title={`${pendingBookings} pending bookings`} sub="Need provider assignment" onPress={() => router.push("/admin-console/bookings")} />
          )}
          {newQuotes > 0 && (
            <NotifRow icon="clipboard" tint={T.sky100} fg={T.sky800} title={`${newQuotes} new quote requests`} sub="Awaiting review" onPress={() => router.push("/admin-console/quotes")} />
          )}
          {pendingBookings === 0 && newQuotes === 0 && (
            <View style={s.empty}>
              <Ionicons name="checkmark-done-circle-outline" size={42} color={T.emerald500} />
              <Text style={s.emptyTitle}>All caught up</Text>
              <Text style={s.emptySub}>No pending bookings or new quotes right now.</Text>
            </View>
          )}
          {logins.length > 0 && (
            <View style={s.section}>
              <Text style={s.sectionTitle}>RECENT ADMIN SIGN-INS</Text>
              {logins.map((l) => (
                <View key={l.id} style={s.loginRow}>
                  <View style={s.dot} />
                  <View style={{ flex: 1 }}>
                    <Text style={s.loginName} numberOfLines={1}>{l.name || l.email}</Text>
                    <Text style={s.loginEmail} numberOfLines={1}>{l.email}</Text>
                  </View>
                  <Text style={s.loginTime}>{relTime(l.at)}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      }
    </AdminShell>
  );
}

function NotifRow({ icon, tint, fg, title, sub, onPress }: { icon: keyof typeof Ionicons.glyphMap; tint: string; fg: string; title: string; sub: string; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.82} style={s.notifCard}>
      <View style={[s.notifIcon, { backgroundColor: tint }]}><Ionicons name={icon} size={18} color={fg} /></View>
      <View style={{ flex: 1 }}>
        <Text style={s.notifTitle}>{title}</Text>
        <Text style={s.notifSub}>{sub}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={T.ink400} />
    </TouchableOpacity>
  );
}

function relTime(iso: string) {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60); if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60); if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24); return `${d}d ago`;
}

const s = StyleSheet.create({
  head: { marginBottom: 14 },
  h1: { fontSize: 22, fontWeight: "900", color: T.ink900, letterSpacing: -0.6 },
  sub: { fontSize: 12, color: T.ink500, marginTop: 3 },
  empty: { alignItems: "center", paddingVertical: 36, gap: 8 },
  emptyTitle: { color: T.ink900, fontSize: 14, fontWeight: "800" },
  emptySub: { color: T.ink500, fontSize: 12, textAlign: "center" },
  notifCard: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 14, backgroundColor: T.white, borderWidth: 1, borderColor: T.ink200 },
  notifIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  notifTitle: { color: T.ink900, fontSize: 13.5, fontWeight: "900" },
  notifSub: { color: T.ink500, fontSize: 11.5, marginTop: 2 },
  section: { marginTop: 14, padding: 14, borderRadius: 14, backgroundColor: T.white, borderWidth: 1, borderColor: T.ink200 },
  sectionTitle: { color: T.ink500, fontSize: 10, fontWeight: "900", letterSpacing: 1.4, marginBottom: 8 },
  loginRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, borderTopWidth: 1, borderTopColor: T.ink100 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: T.navy },
  loginName: { color: T.navy, fontSize: 12, fontWeight: "900" },
  loginEmail: { color: T.ink500, fontSize: 10.5 },
  loginTime: { color: T.ink500, fontSize: 10.5 },
});

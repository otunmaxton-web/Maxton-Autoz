/**
 * Admin — Analytics dashboard.
 *
 * Extends /api/admin/stats counts with completed / cancelled job breakdowns
 * resolved from `bookings_by_status`. Revenue + completed-jobs counters are
 * shown when the endpoint provides them; otherwise a friendly empty state.
 */
import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ActivityIndicator, RefreshControl,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AdminShell, { ADMIN_THEME as T } from "@/src/components/AdminShell";
import { ServiceBarChart, StatusDonut, colorForService, colorForStatus } from "@/src/components/AdminCharts";
import { websiteApi } from "@/src/services/website";

type Pair = { key: string; value: number };
type Breakdowns = {
  bookings_by_service: Pair[]; bookings_by_status: Pair[];
  quotes_by_service: Pair[]; quotes_by_status: Pair[];
  users_by_role: Pair[];
};
type Stats = {
  counts: { users: number; bookings: number; quotes: number; vehicles: number; pending_bookings: number; new_quotes: number };
  breakdowns?: Breakdowns;
};

export default function AdminAnalytics() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await websiteApi.get("/admin/stats");
      setStats(r.data);
    } catch {} finally { setLoading(false); setRefreshing(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (loading) return <AdminShell><View style={{ paddingTop: 32, alignItems: "center" }}><ActivityIndicator color={T.navy} /></View></AdminShell>;
  if (!stats) return <AdminShell><View style={s.empty}><Text style={s.emptyTitle}>Analytics unavailable</Text></View></AdminShell>;

  const bs = stats.breakdowns?.bookings_by_status || [];
  const completed = bs.find((p) => p.key === "completed")?.value || 0;
  const cancelled = bs.find((p) => p.key === "cancelled")?.value || 0;
  const totalBookings = stats.counts.bookings;
  const activeJobs = totalBookings - completed - cancelled;
  const completionRate = totalBookings > 0 ? Math.round((completed / totalBookings) * 100) : 0;

  const bookingsServiceData = (stats.breakdowns?.bookings_by_service || []).map((p) => ({
    label: titleize(p.key), value: p.value, color: colorForService(p.key),
  }));
  const bookingsStatusData = bs.map((p) => ({
    label: titleize(p.key), value: p.value, color: colorForStatus(p.key),
  }));

  return (
    <AdminShell refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={T.navy} />}>
      <View style={s.head}>
        <Text style={s.h1}>Analytics.</Text>
        <Text style={s.sub}>Real-time platform KPIs.</Text>
      </View>
      <View style={s.grid}>
        <Kpi title="Total Users" value={stats.counts.users} icon="people-outline" />
        <Kpi title="Total Bookings" value={totalBookings} icon="calendar-outline" />
        <Kpi title="Active Jobs" value={activeJobs} icon="flash-outline" tint="amber" />
        <Kpi title="Completed" value={completed} icon="checkmark-done-circle-outline" tint="emerald" />
        <Kpi title="Cancelled" value={cancelled} icon="close-circle-outline" tint="rose" />
        <Kpi title="Completion %" value={completionRate} icon="trophy-outline" suffix="%" />
        <Kpi title="Pending Quotes" value={stats.counts.new_quotes} icon="clipboard-outline" />
        <Kpi title="Pending Bookings" value={stats.counts.pending_bookings} icon="time-outline" tint="amber" />
      </View>
      <View style={s.section}>
        <Text style={s.sectionTitle}>BOOKINGS BY SERVICE</Text>
        {bookingsServiceData.length === 0 ? <Text style={s.empty2}>No bookings yet.</Text> : <ServiceBarChart data={bookingsServiceData} />}
      </View>
      <View style={s.section}>
        <Text style={s.sectionTitle}>BOOKINGS BY STATUS</Text>
        {bookingsStatusData.length === 0 ? <Text style={s.empty2}>No bookings yet.</Text> : <StatusDonut data={bookingsStatusData} />}
      </View>
    </AdminShell>
  );
}

function Kpi({ title, value, icon, suffix, tint }: { title: string; value: number; icon: keyof typeof import("@expo/vector-icons").Ionicons.glyphMap; suffix?: string; tint?: "amber" | "emerald" | "rose" }) {
  const colors = tint === "emerald" ? { bg: T.emerald50, fg: T.emerald700 } :
                 tint === "rose"    ? { bg: T.rose50,    fg: T.rose700 } :
                 tint === "amber"   ? { bg: T.amber100,  fg: T.amber800 } :
                                      { bg: T.ink100,    fg: T.navy };
  return (
    <View style={s.kpi}>
      <View style={[s.kpiIcon, { backgroundColor: colors.bg }]}><Ionicons name={icon} size={16} color={colors.fg} /></View>
      <Text style={s.kpiTitle}>{title.toUpperCase()}</Text>
      <Text style={s.kpiValue}>{value.toLocaleString()}{suffix || ""}</Text>
    </View>
  );
}
function titleize(s: string) { return (s || "").replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()); }

const s = StyleSheet.create({
  head: { marginBottom: 14 },
  h1: { fontSize: 22, fontWeight: "900", color: T.ink900, letterSpacing: -0.6 },
  sub: { fontSize: 12, color: T.ink500, marginTop: 3 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 18 },
  kpi: { width: "48%", padding: 12, borderRadius: 12, backgroundColor: T.white, borderWidth: 1, borderColor: T.ink200, gap: 6 },
  kpiIcon: { width: 32, height: 32, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  kpiTitle: { color: T.ink500, fontSize: 10, fontWeight: "900", letterSpacing: 1.2 },
  kpiValue: { color: T.navy, fontSize: 22, fontWeight: "900", letterSpacing: -0.4 },
  section: { marginTop: 12, padding: 14, borderRadius: 14, backgroundColor: T.white, borderWidth: 1, borderColor: T.ink200 },
  sectionTitle: { color: T.ink500, fontSize: 10, fontWeight: "900", letterSpacing: 1.4, marginBottom: 8 },
  empty: { alignItems: "center", paddingVertical: 36, gap: 8 },
  emptyTitle: { color: T.ink900, fontSize: 14, fontWeight: "800" },
  empty2: { color: T.ink500, fontSize: 12, fontStyle: "italic", paddingVertical: 8 },
});

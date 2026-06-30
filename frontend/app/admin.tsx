import { useEffect, useState, useCallback } from "react";
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator, TouchableOpacity, Alert } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, colors, formatPrice } from "@/src/api";
import { useAuth } from "@/src/context/AuthContext";
import { NavHeader } from "@/src/components/NavHeader";

type Stats = {
  users: { total: number; customers: number; providers: number; online_providers: number; signups_last_7d: number };
  bookings: { total: number; completed: number; cancelled: number; in_progress: number; last_7d: number };
  revenue: { total_kobo: number; total_ngn: number; paid_payments: number };
  ai_diagnoses_last_30d: number;
  top_services: { name: string; count: number; revenue_kobo: number }[];
};

type EventItem = { event_type: string; user_id?: string; meta?: any; created_at: string };

export default function Admin() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [denied, setDenied] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const [s, e] = await Promise.all([
        api.get("/admin/stats"),
        api.get("/admin/events?limit=20"),
      ]);
      setStats(s.data);
      setEvents(e.data.events);
      setDenied(false);
    } catch (err: any) {
      if (err?.response?.status === 403) setDenied(true);
      else Alert.alert("Error", err?.response?.data?.detail || "Failed to load");
    }
    setRefreshing(false);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) return <View style={styles.c}><ActivityIndicator color={colors.primary} style={{ marginTop: 80 }} /></View>;

  if (denied) {
    return (
      <SafeAreaView style={styles.c} testID="admin-denied">
        <View style={{ padding: 24, alignItems: "center", marginTop: 80 }}>
          <Text style={{ color: colors.emergency, fontSize: 22, fontWeight: "800" }}>Access Denied</Text>
          <Text style={{ color: colors.textDim, marginTop: 12, textAlign: "center" }}>
            Admin dashboard is restricted to authorized accounts.{"\n"}
            Sign in as <Text style={{ color: colors.primary }}>admin@maxton.ng</Text>
          </Text>
          <TouchableOpacity style={styles.cta} onPress={async () => { await signOut(); router.replace("/"); }}>
            <Text style={styles.ctaText}>SIGN OUT</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // Safety: if API succeeded but no stats payload, show retry instead of crashing
  if (!stats) {
    return (
      <SafeAreaView style={styles.c} testID="admin-empty">
        <View style={{ padding: 24, alignItems: "center", marginTop: 80 }}>
          <Text style={{ color: colors.text, fontSize: 18, fontWeight: "700" }}>Couldn't load admin data</Text>
          <Text style={{ color: colors.textDim, marginTop: 8, textAlign: "center" }}>Pull down to retry, or tap below.</Text>
          <TouchableOpacity style={styles.cta} onPress={load}>
            <Text style={styles.ctaText}>RETRY</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.c} testID="admin-dashboard">
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={colors.textDim} />}
      >
        <NavHeader showBack={false} showHome={true} />
        <View style={styles.header}>
          <View>
            <Text style={styles.h1}>Admin</Text>
            <Text style={styles.sub}>Welcome, {user?.name} · {user?.email}</Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <TouchableOpacity
              onPress={() => router.push("/admin-console")}
              testID="open-admin-console"
              style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 100, backgroundColor: colors.primary }}
            >
              <Text style={{ color: colors.onPrimary, fontWeight: "900", fontSize: 11 }}>CONSOLE</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={load} testID="refresh-admin"><Text style={{ color: colors.primary, fontWeight: "700" }}>↻</Text></TouchableOpacity>
          </View>
        </View>

        {/* Revenue hero */}
        <View style={styles.heroBox}>
          <Text style={styles.heroLabel}>TOTAL REVENUE</Text>
          <Text style={styles.heroNum}>{formatPrice(stats!.revenue.total_kobo)}</Text>
          <Text style={styles.heroSub}>{stats!.revenue.paid_payments} paid · {stats!.bookings.completed} completed jobs</Text>
        </View>

        {/* KPI grid */}
        <View style={styles.grid}>
          <KPI label="USERS" value={stats!.users.total} sub={`+${stats!.users.signups_last_7d} this week`} />
          <KPI label="PROVIDERS" value={stats!.users.providers} sub={`${stats!.users.online_providers} online`} />
          <KPI label="BOOKINGS" value={stats!.bookings.total} sub={`${stats!.bookings.last_7d} this week`} />
          <KPI label="IN PROGRESS" value={stats!.bookings.in_progress} sub={`${stats!.bookings.cancelled} cancelled`} />
        </View>

        {/* ── Live 7-day activity chart ─────────────────── */}
        {(stats as any).daily && (stats as any).daily.length > 0 && (() => {
          const daily: { day: string; date: string; bookings: number; signups: number; revenue_kobo: number }[] = (stats as any).daily;
          const maxBk = Math.max(1, ...daily.map(d => d.bookings));
          const maxSu = Math.max(1, ...daily.map(d => d.signups));
          const max = Math.max(maxBk, maxSu);
          const totBk = daily.reduce((s, d) => s + d.bookings, 0);
          const totSu = daily.reduce((s, d) => s + d.signups, 0);
          const totRev = daily.reduce((s, d) => s + d.revenue_kobo, 0);
          return (
            <>
              <Text style={styles.section}>LAST 7 DAYS · LIVE</Text>
              <View style={styles.chartCard}>
                <View style={{ flexDirection: "row", gap: 16 }}>
                  <View><Text style={styles.kpiSub}>BOOKINGS</Text><Text style={styles.chartStat}>{totBk}</Text></View>
                  <View><Text style={styles.kpiSub}>SIGNUPS</Text><Text style={[styles.chartStat, { color: colors.success }]}>{totSu}</Text></View>
                  <View style={{ flex: 1, alignItems: "flex-end" }}><Text style={styles.kpiSub}>REVENUE</Text><Text style={[styles.chartStat, { color: colors.primary }]}>{formatPrice(totRev)}</Text></View>
                </View>
                <View style={{ flexDirection: "row", height: 140, alignItems: "flex-end", marginTop: 18, gap: 6 }}>
                  {daily.map((d, i) => {
                    const bkH = Math.max(2, (d.bookings / max) * 130);
                    const suH = Math.max(2, (d.signups / max) * 130);
                    const isToday = i === daily.length - 1;
                    return (
                      <View key={i} style={{ flex: 1, alignItems: "center" }}>
                        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 3, height: 130 }}>
                          <View style={{ width: 9, height: bkH, backgroundColor: colors.primary, borderRadius: 3, opacity: isToday ? 1 : 0.85 }} />
                          <View style={{ width: 9, height: suH, backgroundColor: colors.success, borderRadius: 3, opacity: isToday ? 1 : 0.85 }} />
                        </View>
                        <Text style={[styles.serviceMeta, isToday && { color: colors.primary, fontWeight: "800" }, { marginTop: 6 }]}>{d.day}</Text>
                      </View>
                    );
                  })}
                </View>
                <View style={{ flexDirection: "row", gap: 18, marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.borderSoft }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} />
                    <Text style={styles.legendText}>Bookings</Text>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.success }} />
                    <Text style={styles.legendText}>Signups</Text>
                  </View>
                </View>
              </View>
            </>
          );
        })()}

        {/* Top services */}
        <Text style={styles.section}>TOP SERVICES</Text>
        <View style={styles.servicesBox}>
          {stats!.top_services.length === 0 ? (
            <Text style={{ color: colors.textDim }}>No bookings yet</Text>
          ) : stats!.top_services.map((s, i) => {
            const max = stats!.top_services[0].count || 1;
            return (
              <View key={i} style={styles.serviceRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.serviceName}>{s.name}</Text>
                  <Text style={styles.serviceMeta}>{s.count} jobs · {formatPrice(s.revenue_kobo)}</Text>
                </View>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: `${(s.count / max) * 100}%` }]} />
                </View>
              </View>
            );
          })}
        </View>

        {/* AI usage */}
        <View style={styles.aiBox}>
          <Text style={{ color: "#000", fontSize: 12, fontWeight: "800", letterSpacing: 1.2 }}>🤖 AI DIAGNOSES (30d)</Text>
          <Text style={{ color: "#000", fontSize: 36, fontWeight: "900", marginTop: 4 }}>{stats!.ai_diagnoses_last_30d}</Text>
        </View>

        {/* Verifications CTA */}
        <TouchableOpacity testID="goto-verifications" style={styles.verifyBtn} onPress={() => router.push("/admin-verify")}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: "800" }}>🪪 Pro Verifications</Text>
            <Text style={{ color: colors.textDim, fontSize: 12, marginTop: 4 }}>Review uploaded govt documents</Text>
          </View>
          <Text style={{ color: colors.text, fontSize: 20 }}>›</Text>
        </TouchableOpacity>

        {/* Event stream */}
        <Text style={styles.section}>RECENT EVENTS</Text>
        <View style={styles.eventsBox}>
          {events.length === 0 ? (
            <Text style={{ color: colors.textDim, padding: 12 }}>No events yet</Text>
          ) : events.map((e, i) => (
            <View key={i} style={styles.eventRow}>
              <View style={[styles.eventDot, { backgroundColor: eventColor(e.event_type) }]} />
              <View style={{ flex: 1 }}>
                <Text style={styles.eventType}>{prettyEvent(e.event_type)}</Text>
                <Text style={styles.eventMeta}>{e.user_id?.slice(-6) || "anon"} · {new Date(e.created_at).toLocaleString()}</Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function KPI({ label, value, sub }: { label: string; value: number; sub: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={styles.kpiLabel}>{label}</Text>
      <Text style={styles.kpiNum}>{value.toLocaleString()}</Text>
      <Text style={styles.kpiSub}>{sub}</Text>
    </View>
  );
}

function prettyEvent(t: string) {
  const m: any = {
    user_signup: "👤 New user signup",
    user_login: "🔑 User login",
    booking_created: "🆘 Booking created",
    ai_diagnose: "🤖 AI diagnosis",
  };
  return m[t] || t;
}
function eventColor(t: string) {
  // Muted: only emergency events get the brand accent, everything else is dim
  const m: any = { booking_created: colors.emergency, ai_diagnose: colors.primary };
  return m[t] || colors.textMuted;
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  h1: { color: colors.text, fontSize: 32, fontWeight: "900", letterSpacing: -1 },
  sub: { color: colors.textDim, fontSize: 13, marginTop: 4 },
  heroBox: { backgroundColor: colors.surface, padding: 24, borderRadius: 24, marginTop: 20, borderWidth: 1, borderColor: colors.borderSoft },
  heroLabel: { color: colors.textDim, fontSize: 11, fontWeight: "800", letterSpacing: 1.5 },
  heroNum: { color: colors.primary, fontSize: 44, fontWeight: "900", letterSpacing: -2, marginTop: 6 },
  heroSub: { color: colors.textDim, fontSize: 13, fontWeight: "600", marginTop: 4 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 16 },
  kpi: { width: "47.5%", backgroundColor: colors.surface, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: colors.border },
  kpiLabel: { color: colors.textDim, fontSize: 10, fontWeight: "800", letterSpacing: 1.2 },
  kpiNum: { color: colors.text, fontSize: 28, fontWeight: "900", marginTop: 4 },
  kpiSub: { color: colors.textDim, fontSize: 11, marginTop: 2 },
  chartCard: { backgroundColor: colors.surface, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: colors.border },
  chartStat: { color: colors.text, fontSize: 20, fontWeight: "900", marginTop: 2, letterSpacing: -0.4 },
  legendText: { color: colors.textDim, fontSize: 11, fontWeight: "600" },
  section: { color: colors.textDim, fontSize: 11, fontWeight: "800", letterSpacing: 1.5, marginTop: 24, marginBottom: 10 },
  servicesBox: { backgroundColor: colors.surface, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: colors.border },
  serviceRow: { marginVertical: 6 },
  serviceName: { color: colors.text, fontSize: 14, fontWeight: "700" },
  serviceMeta: { color: colors.textDim, fontSize: 11, marginTop: 2 },
  barTrack: { height: 5, backgroundColor: colors.bg, borderRadius: 3, marginTop: 6, overflow: "hidden" },
  barFill: { height: "100%", backgroundColor: colors.primary, borderRadius: 3 },
  aiBox: { backgroundColor: colors.surface, padding: 20, borderRadius: 16, marginTop: 16, borderWidth: 1, borderColor: colors.borderSoft, borderLeftWidth: 3, borderLeftColor: colors.primary },
  verifyBtn: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, padding: 18, borderRadius: 16, marginTop: 16, borderWidth: 1, borderColor: colors.border },
  eventsBox: { backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.border },
  eventRow: { flexDirection: "row", alignItems: "center", padding: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  eventDot: { width: 8, height: 8, borderRadius: 4, marginRight: 12 },
  eventType: { color: colors.text, fontSize: 14, fontWeight: "700" },
  eventMeta: { color: colors.textDim, fontSize: 11, marginTop: 2 },
  cta: { backgroundColor: colors.primary, paddingHorizontal: 32, paddingVertical: 14, borderRadius: 100, marginTop: 20 },
  ctaText: { color: colors.onPrimary, fontWeight: "800", letterSpacing: 1 },
});

/**
 * Mobile Admin Overview — 1:1 port of /app/website-netlify/app/admin/page.tsx.
 *
 * Mirrors:
 *   • 4 stat cards (Users / Bookings / Quotes / Vehicles) with click-through.
 *   • 3 "Recent" panels (users / bookings / quotes) with "View all" links.
 *   • Admin sign-in audit log table (last 10).
 *   • LIVE auto-refresh every 15s with Pause/Resume + manual refresh button.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, RefreshControl,
  Linking, Platform,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import AdminShell, { ADMIN_THEME as T } from "@/src/components/AdminShell";
import { ServiceBarChart, StatusDonut, colorForService, colorForStatus } from "@/src/components/AdminCharts";
import { websiteApi } from "@/src/services/website";
import { useAuth } from "@/src/context/AuthContext";

type Counts = { users: number; bookings: number; quotes: number; vehicles: number; pending_bookings: number; new_quotes: number };
type RecentBooking = { id: string; name: string; email: string; service: string; status: string; created_at: string };
type RecentQuote = { id: string; name: string; email: string; service: string; status: string; created_at: string };
type RecentUser = { id: string; name: string; email: string; role: string; created_at: string };
type Pair = { key: string; value: number };
type Breakdowns = {
  bookings_by_service: Pair[]; bookings_by_status: Pair[];
  quotes_by_service: Pair[]; quotes_by_status: Pair[];
  users_by_role: Pair[];
};
type Stats = {
  counts: Counts;
  breakdowns?: Breakdowns;
  recent: { bookings: RecentBooking[]; quotes: RecentQuote[]; users: RecentUser[] };
};
type Login = { id: string; email: string; name: string; ip: string; user_agent: string; at: string };

const REFRESH_MS = 15000;

function titleize(s: string) {
  return (s || "").replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
function relTime(iso: string) {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60); if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60); if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24); if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString();
}
function shortAgent(ua: string) {
  if (!ua) return "—";
  const m = ua.match(/(Edg|Chrome|Firefox|Safari)\/[\d.]+/);
  const os = ua.match(/\(([^)]+)\)/);
  return `${m ? m[0].split("/")[0] : "Unknown"}${os ? " · " + os[1].split(";")[0] : ""}`;
}

export default function AdminOverview() {
  const router = useRouter();
  const [stats, setStats] = useState<Stats | null>(null);
  const [logins, setLogins] = useState<Login[]>([]);
  const [err, setErr] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const [s, l] = await Promise.all([
        websiteApi.get("/admin/stats").then((r) => r.data).catch((e) => ({ ok: false, error: e?.response?.status === 403 ? "Admin access only." : e?.message })),
        websiteApi.get("/admin/logins?limit=10").then((r) => r.data).catch(() => ({ ok: false })),
      ]);
      if (!s?.ok) { setErr(String(s?.error || "failed_to_load")); return; }
      setStats(s as Stats);
      if (l?.ok) setLogins(l.logins || []);
      setErr("");
      setLastUpdated(new Date());
    } catch { setErr("Network error."); }
    finally { setRefreshing(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!autoRefresh) return;
    timerRef.current = setInterval(() => { load(); }, REFRESH_MS);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [autoRefresh, load]);

  return (
    <AdminShell refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={T.navy} />}>
      {/* ─── Welcome header ─────────────────────────────────────────── */}
      <WelcomeHeader />

      {/* ─── 3 Primary action cards (mirrors the website) ───────────── */}
      <View style={s.actionGrid}>
        <ActionCard
          title="Book a Service"
          desc="Pick a date, time and verified provider."
          icon="calendar"
          accent={T.navy}
          onPress={() => router.push("/admin-console/bookings")}
          testID="action-book-service"
        />
        <ActionCard
          title="Get a Quote"
          desc="Send details and photos and receive pricing."
          icon="clipboard"
          accent={T.navy}
          onPress={() => router.push("/admin-console/quotes")}
          testID="action-get-quote"
        />
        <ActionCard
          title="Explore Services"
          desc="Browse the full Maxton service catalog."
          icon="grid"
          accent={T.navy}
          onPress={() => router.push("/(customer)/home")}
          testID="action-explore-services"
        />
      </View>

      {/* ─── 24/7 Dispatch Tile ─────────────────────────────────────── */}
      <DispatchTile />

      {/* h1 + live indicator */}
      <View style={s.hRow}>
        <View style={{ flex: 1 }}>
          <Text style={s.h1}>Overview.</Text>
          <Text style={s.subtitle}>Live counts across the platform.</Text>
        </View>
        <View style={s.livePill}>
          <View style={s.liveDotWrap}>
            <View style={s.liveDotPing} />
            <View style={s.liveDot} />
          </View>
          <Text style={s.livePillText}>{autoRefresh ? "LIVE" : "PAUSED"}</Text>
        </View>
      </View>

      <View style={s.controlRow}>
        {lastUpdated ? (
          <Text style={s.metaTime}>
            Last updated {lastUpdated.toLocaleTimeString()} · auto-refresh every {REFRESH_MS / 1000}s
          </Text>
        ) : <View />}
        <View style={{ flexDirection: "row", gap: 6 }}>
          <TouchableOpacity onPress={() => setAutoRefresh((a) => !a)} testID="toggle-auto-refresh" hitSlop={8}>
            <Text style={s.controlLink}>{autoRefresh ? "Pause" : "Resume"}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={load} disabled={refreshing} testID="manual-refresh" hitSlop={8} style={s.refreshBtn}>
            {refreshing ? <ActivityIndicator size="small" color={T.navy} /> : <Ionicons name="refresh" size={14} color={T.navy} />}
          </TouchableOpacity>
        </View>
      </View>

      {err && !stats ? (
        <View style={s.errBox}>
          <Ionicons name="alert-circle" size={16} color={T.rose700} />
          <Text style={s.errText}>{err}</Text>
        </View>
      ) : !stats ? (
        <View style={{ paddingTop: 32, alignItems: "center" }}><ActivityIndicator color={T.navy} /></View>
      ) : (
        <>
          {/* Stat grid: 2 per row on mobile (vs 4 on web) */}
          <View style={s.statGrid}>
            <StatCard title="Users" value={stats.counts.users} icon="people-outline" onPress={() => router.push("/admin-console/users")} />
            <StatCard title="Bookings" value={stats.counts.bookings}
              hint={stats.counts.pending_bookings ? `${stats.counts.pending_bookings} pending` : undefined}
              icon="calendar-outline" onPress={() => router.push("/admin-console/bookings")} />
            <StatCard title="Quotes" value={stats.counts.quotes}
              hint={stats.counts.new_quotes ? `${stats.counts.new_quotes} new` : undefined}
              icon="clipboard-outline" onPress={() => router.push("/admin-console/quotes")} />
            <StatCard title="Vehicles" value={stats.counts.vehicles} icon="car-outline" />
          </View>

          {/* Color-coded breakdown charts */}
          <DashboardCharts breakdowns={stats.breakdowns} />

          {/* 3 recent panels (stacked on mobile) */}
          <View style={{ gap: 12, marginTop: 18 }}>
            <Panel title="Recent users" linkLabel="Users" onPress={() => router.push("/admin-console/users")} empty="No users yet.">
              {stats.recent.users.map((u) => (
                <RecentRow key={u.id} primary={u.name} secondary={u.email}
                  right={<RolePill role={u.role as any} />} time={u.created_at} />
              ))}
            </Panel>
            <Panel title="Recent bookings" linkLabel="Bookings" onPress={() => router.push("/admin-console/bookings")} empty="No bookings yet.">
              {stats.recent.bookings.map((b) => (
                <RecentRow key={b.id} primary={titleize(b.service)} secondary={`${b.name} · ${b.email}`}
                  right={<StatusPill status={b.status} />} time={b.created_at} />
              ))}
            </Panel>
            <Panel title="Recent quotes" linkLabel="Quotes" onPress={() => router.push("/admin-console/quotes")} empty="No quotes yet.">
              {stats.recent.quotes.map((q) => (
                <RecentRow key={q.id} primary={titleize(q.service)} secondary={`${q.name} · ${q.email}`}
                  right={<StatusPill status={q.status} />} time={q.created_at} />
              ))}
            </Panel>
          </View>

          {/* Admin sign-ins audit log */}
          <View style={s.auditCard}>
            <View style={s.auditHead}>
              <Ionicons name="shield-checkmark" size={16} color={T.navy} />
              <Text style={s.auditTitle}>ADMIN SIGN-INS</Text>
              <View style={s.mutedPill}><Text style={s.mutedPillText}>AUDIT LOG</Text></View>
              <Text style={s.auditMeta}>last 10</Text>
            </View>
            {logins.length === 0 ? (
              <Text style={s.auditEmpty}>No admin sign-ins recorded yet. Sign in once as admin to populate this audit log.</Text>
            ) : (
              <View style={{ marginTop: 8, gap: 0 }}>
                {logins.map((l) => (
                  <View key={l.id} style={s.loginRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.loginName}>{l.name || "—"}</Text>
                      <Text style={s.loginEmail}>{l.email}</Text>
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      <Text style={s.loginIp}>{l.ip || "—"}</Text>
                      <Text style={s.loginAgent} numberOfLines={1}>{shortAgent(l.user_agent)}</Text>
                      <Text style={s.loginTime}>{relTime(l.at)}</Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        </>
      )}
    </AdminShell>
  );
}

/* ─── reusable bits ─────────────────────────────────────────────────────── */
function WelcomeHeader() {
  const { user, logout } = useAuth();
  const router = useRouter();
  if (!user) return null;
  const firstName = (user.name || "Admin").split(" ")[0];
  const role = String(user.role || "admin").toLowerCase();
  const roleLabel = role === "super_admin" ? "Super Admin" : "Administrator";
  const onSignOut = async () => {
    try { await logout?.(); } catch {}
    router.replace("/(auth)/login");
  };
  return (
    <View style={s.welcomeWrap} testID="admin-welcome-header">
      <View style={s.welcomeAvatar}>
        <Ionicons name="shield-checkmark" size={20} color={T.white} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.welcomeGreeting}>Welcome,</Text>
        <Text style={s.welcomeName}>{firstName}.</Text>
        <Text style={s.welcomeEmail} numberOfLines={1}>{user.email}</Text>
        <View style={s.welcomeBadgeRow}>
          <View style={s.welcomeRoleBadge}>
            <Ionicons name="shield-checkmark" size={9} color={T.white} />
            <Text style={s.welcomeRoleBadgeText}>{roleLabel.toUpperCase()}</Text>
          </View>
        </View>
      </View>
      <View style={s.welcomeActions}>
        <View style={[s.welcomeChip, { backgroundColor: T.navy }]}>
          <Text style={[s.welcomeChipText, { color: T.white }]}>Admin</Text>
        </View>
        <TouchableOpacity onPress={onSignOut} style={s.welcomeSignOut} testID="welcome-sign-out" activeOpacity={0.7}>
          <Ionicons name="log-out-outline" size={13} color={T.rose700} />
          <Text style={s.welcomeSignOutText}>Sign Out</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function ActionCard({
  title, desc, icon, accent, onPress, testID,
}: {
  title: string; desc: string; icon: keyof typeof Ionicons.glyphMap;
  accent: string; onPress: () => void; testID?: string;
}) {
  return (
    <TouchableOpacity onPress={onPress} style={s.actionCard} activeOpacity={0.85} testID={testID}>
      <View style={[s.actionIcon, { backgroundColor: accent }]}>
        <Ionicons name={icon} size={20} color={T.white} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.actionTitle}>{title}</Text>
        <Text style={s.actionDesc} numberOfLines={2}>{desc}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={T.ink400} />
    </TouchableOpacity>
  );
}

function DispatchTile() {
  const phone = "+234 810 996 4986";
  const dial = async () => {
    const tel = `tel:${phone.replace(/\s+/g, "")}`;
    try {
      if (Platform.OS === "web") {
        window.open(tel, "_self");
      } else {
        await Linking.openURL(tel);
      }
    } catch {}
  };
  return (
    <TouchableOpacity onPress={dial} activeOpacity={0.85} style={s.dispatchTile} testID="dispatch-tile">
      <View style={s.dispatchIcon}>
        <Ionicons name="call" size={20} color={T.white} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.dispatchTag}>24/7 DISPATCH LINE</Text>
        <Text style={s.dispatchPhone}>{phone}</Text>
        <Text style={s.dispatchSub}>Lagos, Nigeria · Tap to call</Text>
      </View>
      <View style={s.dispatchBtn}>
        <Text style={s.dispatchBtnText}>CALL</Text>
      </View>
    </TouchableOpacity>
  );
}

function DashboardCharts({ breakdowns }: { breakdowns?: Breakdowns }) {
  if (!breakdowns) return null;
  const bookingsServiceData = breakdowns.bookings_by_service.map((p) => ({
    label: titleize(p.key), value: p.value, color: colorForService(p.key),
  }));
  const quotesServiceData = breakdowns.quotes_by_service.map((p) => ({
    label: titleize(p.key), value: p.value, color: colorForService(p.key),
  }));
  const bookingsStatusData = breakdowns.bookings_by_status.map((p) => ({
    label: titleize(p.key.replace("_", " ")), value: p.value, color: colorForStatus(p.key),
  }));
  const quotesStatusData = breakdowns.quotes_by_status.map((p) => ({
    label: titleize(p.key.replace("_", " ")), value: p.value, color: colorForStatus(p.key),
  }));

  const empty =
    bookingsServiceData.length === 0 && quotesServiceData.length === 0 &&
    bookingsStatusData.length === 0 && quotesStatusData.length === 0;
  if (empty) {
    return (
      <View style={[s.panel, { marginTop: 18 }]}>
        <View style={s.panelHead}>
          <Text style={s.panelTitle}>SERVICE BREAKDOWN</Text>
          <View style={s.mutedPill}><Text style={s.mutedPillText}>CHARTS</Text></View>
        </View>
        <Text style={[s.panelEmpty, { marginTop: 10 }]}>
          Charts appear once you have some bookings or quotes. Color-coded by service & status.
        </Text>
      </View>
    );
  }

  return (
    <View style={{ gap: 12, marginTop: 18 }}>
      <View style={s.panel}>
        <View style={s.panelHead}>
          <Text style={s.panelTitle}>BOOKINGS BY SERVICE</Text>
          <View style={s.mutedPill}><Text style={s.mutedPillText}>COLOR-CODED</Text></View>
        </View>
        <View style={{ marginTop: 12 }}>
          {bookingsServiceData.length === 0
            ? <Text style={s.panelEmpty}>No bookings yet.</Text>
            : <ServiceBarChart data={bookingsServiceData} />}
        </View>
      </View>

      <View style={s.panel}>
        <View style={s.panelHead}>
          <Text style={s.panelTitle}>BOOKINGS BY STATUS</Text>
          <View style={s.mutedPill}><Text style={s.mutedPillText}>DONUT</Text></View>
        </View>
        <View style={{ marginTop: 12 }}>
          {bookingsStatusData.length === 0
            ? <Text style={s.panelEmpty}>No bookings yet.</Text>
            : <StatusDonut data={bookingsStatusData} />}
        </View>
      </View>

      <View style={s.panel}>
        <View style={s.panelHead}>
          <Text style={s.panelTitle}>QUOTES BY SERVICE</Text>
          <View style={s.mutedPill}><Text style={s.mutedPillText}>COLOR-CODED</Text></View>
        </View>
        <View style={{ marginTop: 12 }}>
          {quotesServiceData.length === 0
            ? <Text style={s.panelEmpty}>No quotes yet.</Text>
            : <ServiceBarChart data={quotesServiceData} />}
        </View>
      </View>

      <View style={s.panel}>
        <View style={s.panelHead}>
          <Text style={s.panelTitle}>QUOTES BY STATUS</Text>
          <View style={s.mutedPill}><Text style={s.mutedPillText}>DONUT</Text></View>
        </View>
        <View style={{ marginTop: 12 }}>
          {quotesStatusData.length === 0
            ? <Text style={s.panelEmpty}>No quotes yet.</Text>
            : <StatusDonut data={quotesStatusData} />}
        </View>
      </View>
    </View>
  );
}

function StatCard({ title, value, hint, icon, onPress }: { title: string; value: number; hint?: string; icon: keyof typeof Ionicons.glyphMap; onPress?: () => void }) {
  const inner = (
    <View style={s.statCard}>
      <View style={s.statHead}>
        <Text style={s.statTitle}>{title.toUpperCase()}</Text>
        <Ionicons name={icon} size={16} color={T.navy} />
      </View>
      <Text style={s.statValue}>{value}</Text>
      {hint ? <Text style={s.statHint}><Ionicons name="time-outline" size={10} color={T.ember} /> {hint}</Text> : null}
    </View>
  );
  return onPress ? <TouchableOpacity onPress={onPress} activeOpacity={0.75} style={{ width: "48%" }} testID={`stat-${title.toLowerCase()}`}>{inner}</TouchableOpacity> : <View style={{ width: "48%" }}>{inner}</View>;
}

function Panel({ title, linkLabel, onPress, empty, children }: { title: string; linkLabel: string; onPress: () => void; empty: string; children: React.ReactNode }) {
  const items = React.Children.toArray(children);
  const hasItems = items.length > 0;
  return (
    <View style={s.panel}>
      <View style={s.panelHead}>
        <Text style={s.panelTitle}>{title.toUpperCase()}</Text>
        <TouchableOpacity onPress={onPress} hitSlop={8}>
          <Text style={s.panelLink}>View all</Text>
        </TouchableOpacity>
      </View>
      <View style={s.panelBody}>
        {hasItems ? children : <Text style={s.panelEmpty}>{empty}</Text>}
      </View>
    </View>
  );
}

function RecentRow({ primary, secondary, right, time }: { primary: string; secondary: string; right?: React.ReactNode; time?: string }) {
  return (
    <View style={s.recentRow}>
      <View style={s.recentRowTop}>
        <Text style={s.recentPrimary} numberOfLines={1}>{primary}</Text>
        {right}
      </View>
      <View style={s.recentRowBot}>
        <Text style={s.recentSecondary} numberOfLines={1}>{secondary}</Text>
        {time ? <Text style={s.recentTime}>{relTime(time)}</Text> : null}
      </View>
    </View>
  );
}

function StatusPill({ status }: { status: string }) {
  const label = (status || "").replace("_", " ").toUpperCase();
  const colorMap: Record<string, { bg: string; fg: string }> = {
    pending:     { bg: T.amber100,   fg: T.amber800 },
    confirmed:   { bg: T.emerald50,  fg: T.emerald700 },
    in_progress: { bg: T.sky100,     fg: T.sky800 },
    completed:   { bg: T.ink100,     fg: T.ink700 },
    cancelled:   { bg: T.rose50,     fg: T.rose700 },
    new:         { bg: T.amber100,   fg: T.amber800 },
    reviewing:   { bg: T.sky100,     fg: T.sky800 },
    sent:        { bg: T.emerald50,  fg: T.emerald700 },
    approved:    { bg: T.emerald50,  fg: T.emerald700 },
    declined:    { bg: T.rose50,     fg: T.rose700 },
  };
  const c = colorMap[status] || { bg: T.ink100, fg: T.ink700 };
  return <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: c.bg }}><Text style={{ color: c.fg, fontSize: 9, fontWeight: "900", letterSpacing: 0.8 }}>{label}</Text></View>;
}

function RolePill({ role }: { role: "admin" | "user" | string }) {
  const isAdmin = role === "admin";
  return (
    <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: isAdmin ? T.navy : T.ink100 }}>
      <Text style={{ color: isAdmin ? "#fff" : T.ink700, fontSize: 9, fontWeight: "900", letterSpacing: 0.8 }}>{role.toUpperCase()}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  hRow: { flexDirection: "row", alignItems: "flex-end", gap: 10 },
  h1: { color: T.navy, fontSize: 30, fontWeight: "900", letterSpacing: -0.8 },
  subtitle: { color: T.ink500, fontSize: 12, marginTop: 2 },
  livePill: {
    flexDirection: "row", alignItems: "center", gap: 5,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 100,
    backgroundColor: T.emerald50, borderWidth: 1, borderColor: T.emerald200,
  },
  liveDotWrap: { width: 8, height: 8, justifyContent: "center", alignItems: "center" },
  liveDot: { width: 6, height: 6, borderRadius: 6, backgroundColor: T.emerald500 },
  liveDotPing: { position: "absolute", width: 8, height: 8, borderRadius: 8, backgroundColor: T.emerald500, opacity: 0.6 },
  livePillText: { color: T.emerald700, fontSize: 9, fontWeight: "900", letterSpacing: 1.2 },

  controlRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 6, marginBottom: 14, gap: 8 },
  metaTime: { color: T.ink500, fontSize: 10, flex: 1 },
  controlLink: { color: T.navy, fontSize: 11, fontWeight: "900", textDecorationLine: "underline" },
  refreshBtn: { width: 28, height: 28, borderRadius: 100, alignItems: "center", justifyContent: "center", backgroundColor: T.ink100 },

  errBox: { flexDirection: "row", gap: 8, padding: 12, borderRadius: 12, backgroundColor: T.rose50, borderWidth: 1, borderColor: T.rose200 },
  errText: { flex: 1, color: T.rose700, fontSize: 12, fontWeight: "700" },

  statGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 12, rowGap: 12 },
  statCard: { backgroundColor: "#fff", borderWidth: 1, borderColor: T.ink200, borderRadius: 16, padding: 14 },
  statHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  statTitle: { color: T.ink500, fontSize: 10, fontWeight: "900", letterSpacing: 1.4 },
  statValue: { color: T.navy, fontSize: 28, fontWeight: "900", marginTop: 4 },
  statHint: { color: T.ember, fontSize: 10, fontWeight: "800", marginTop: 2 },

  panel: { backgroundColor: "#fff", borderWidth: 1, borderColor: T.ink200, borderRadius: 16, padding: 14 },
  panelHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  panelTitle: { color: T.navy, fontSize: 11, fontWeight: "900", letterSpacing: 1.2 },
  panelLink: { color: T.navy, fontSize: 11, fontWeight: "900", textDecorationLine: "underline" },
  panelBody: { marginTop: 10, gap: 10 },
  panelEmpty: { color: T.ink500, fontSize: 12 },

  recentRow: { gap: 2 },
  recentRowTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  recentPrimary: { flex: 1, color: T.navy, fontSize: 13, fontWeight: "900", textTransform: "capitalize" },
  recentRowBot: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  recentSecondary: { flex: 1, color: T.ink500, fontSize: 11 },
  recentTime: { color: T.ink400, fontSize: 10, fontWeight: "700" },

  auditCard: { backgroundColor: "#fff", borderWidth: 1, borderColor: T.ink200, borderRadius: 16, padding: 14, marginTop: 16 },
  auditHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  auditTitle: { color: T.navy, fontSize: 11, fontWeight: "900", letterSpacing: 1.2 },
  mutedPill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: T.ink100 },
  mutedPillText: { color: T.ink700, fontSize: 8, fontWeight: "900", letterSpacing: 1 },
  auditMeta: { color: T.ink500, fontSize: 10, marginLeft: "auto" },
  auditEmpty: { color: T.ink500, fontSize: 11, textAlign: "center", marginTop: 16 },
  loginRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 8, borderTopWidth: 1, borderTopColor: T.ink100, gap: 12 },
  loginName: { color: T.navy, fontSize: 12, fontWeight: "900" },
  loginEmail: { color: T.ink500, fontSize: 10 },
  loginIp: { color: T.ink500, fontSize: 10, fontFamily: "monospace" },
  loginAgent: { color: T.ink500, fontSize: 10, maxWidth: 160 },
  loginTime: { color: T.ink500, fontSize: 10, marginTop: 2 },

  /* ─── Welcome header ─────────────────────────────────────────────── */
  welcomeWrap: {
    flexDirection: "row", alignItems: "flex-start", gap: 14,
    padding: 16, marginBottom: 16,
    backgroundColor: T.white, borderRadius: 16, borderWidth: 1, borderColor: T.ink200,
  },
  welcomeAvatar: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: T.navy, alignItems: "center", justifyContent: "center",
  },
  welcomeGreeting: { color: T.ink500, fontSize: 12, fontWeight: "700" },
  welcomeName: { color: T.ink900, fontSize: 22, fontWeight: "900", letterSpacing: -0.6, marginTop: -2 },
  welcomeEmail: { color: T.ink500, fontSize: 11.5, marginTop: 3 },
  welcomeBadgeRow: { flexDirection: "row", gap: 6, marginTop: 8 },
  welcomeRoleBadge: {
    flexDirection: "row", alignItems: "center", gap: 4,
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 100, backgroundColor: T.navy,
  },
  welcomeRoleBadgeText: { color: T.white, fontSize: 9, fontWeight: "900", letterSpacing: 1.2 },
  welcomeActions: { gap: 6, alignItems: "flex-end" },
  welcomeChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 100 },
  welcomeChipText: { fontSize: 11, fontWeight: "900", letterSpacing: 0.4 },
  welcomeSignOut: {
    flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 6,
    borderRadius: 100, borderWidth: 1, borderColor: T.rose200, backgroundColor: T.rose50,
  },
  welcomeSignOutText: { color: T.rose700, fontSize: 11, fontWeight: "900" },

  /* ─── Primary action cards ──────────────────────────────────────── */
  actionGrid: { gap: 10, marginBottom: 14 },
  actionCard: {
    flexDirection: "row", alignItems: "center", gap: 14,
    padding: 14, backgroundColor: T.white,
    borderRadius: 14, borderWidth: 1, borderColor: T.ink200,
  },
  actionIcon: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  actionTitle: { color: T.ink900, fontSize: 15, fontWeight: "900", letterSpacing: -0.3 },
  actionDesc: { color: T.ink500, fontSize: 12, marginTop: 2, lineHeight: 16 },

  /* ─── 24/7 Dispatch tile ────────────────────────────────────────── */
  dispatchTile: {
    flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 20,
    padding: 16, backgroundColor: T.navy, borderRadius: 16,
  },
  dispatchIcon: {
    width: 44, height: 44, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center", justifyContent: "center",
  },
  dispatchTag: { color: "rgba(255,255,255,0.74)", fontSize: 10, fontWeight: "900", letterSpacing: 1.6 },
  dispatchPhone: { color: T.white, fontSize: 17, fontWeight: "900", marginTop: 2, letterSpacing: 0.2 },
  dispatchSub: { color: "rgba(255,255,255,0.74)", fontSize: 11, marginTop: 2 },
  dispatchBtn: {
    paddingHorizontal: 14, paddingVertical: 9, borderRadius: 100, backgroundColor: T.white,
  },
  dispatchBtnText: { color: T.navy, fontSize: 11, fontWeight: "900", letterSpacing: 1 },
});

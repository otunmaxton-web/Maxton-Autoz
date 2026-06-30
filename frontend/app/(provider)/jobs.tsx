import { useEffect, useState, useCallback, useMemo } from "react";
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, RefreshControl, ActivityIndicator, Switch, Alert } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, formatPrice } from "@/src/api";
import { useAuth } from "@/src/context/AuthContext";
import { Jobs, Mechanics, type MechanicJob, type JobsEarnings } from "@/src/services/website";

/* ── 2026-Q3: this screen is fully Postgres-backed.
 *    Old FastAPI/Mongo `/provider/*` endpoints are deprecated.
 *
 *    Job statuses (Postgres): offered → accepted → started → completed
 *    Old → new mapping in UI:
 *      "Incoming"  = jobs in `offered`
 *      "In progress" = jobs in `accepted` | `en_route` | `started`
 *      "Completed today" = jobs in `completed` from today
 */
function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

export default function ProviderJobs() {
  const router = useRouter();
  const { user, refresh } = useAuth();
  const [online, setOnline] = useState<boolean>(false);
  const [jobs, setJobs] = useState<MechanicJob[]>([]);
  const [earnings, setEarnings] = useState<JobsEarnings | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<"jobs" | "earnings">("jobs");
  const [open, setOpen] = useState<Record<string, boolean>>({ incoming: true, active: true, today: true });

  const load = useCallback(async () => {
    try {
      const [j, e, me] = await Promise.all([
        Jobs.mine().catch(() => [] as MechanicJob[]),
        Jobs.earnings().catch(() => null),
        Mechanics.me().catch(() => null),
      ]);
      setJobs(j);
      setEarnings(e);
      if (me) setOnline(!!me.online);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const toggle = async (v: boolean) => {
    setOnline(v);
    try { await Mechanics.updateLocation({ online: v }); } catch {}
    refresh();
  };

  const act = async (jobId: string, action: "accept" | "decline" | "start" | "complete", price?: number) => {
    try {
      await Jobs.action(Number(jobId), action, action === "complete" && price ? { price_paid_kobo: price } : undefined);
      load();
    } catch (e: any) {
      Alert.alert("Error", e?.response?.data?.error || "Failed");
    }
  };

  // Buckets
  const incoming = useMemo(() => jobs.filter((j) => j.status === "offered"), [jobs]);
  const active = useMemo(() => jobs.filter((j) => ["accepted", "en_route", "started"].includes(j.status)), [jobs]);
  const todayCompleted = useMemo(() => {
    // Use earnings.jobs_today when available; otherwise fall back to date filter.
    const completed = jobs.filter((j) => j.status === "completed");
    if (!completed.length) return [] as MechanicJob[];
    const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
    return completed.filter((j) => j.completed_at && new Date(j.completed_at) >= startOfDay);
  }, [jobs]);

  const firstName = (user?.name || "Driver").split(" ")[0];
  const totalToday = earnings?.today_kobo ?? todayCompleted.reduce((s, j) => s + (j.price_paid_kobo || 0), 0);
  const totalAll = earnings?.total_kobo ?? 0;
  const jobsCompleted = earnings?.jobs_completed ?? todayCompleted.length;

  const toggleSection = (k: string) => setOpen((o) => ({ ...o, [k]: !o[k] }));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID="provider-jobs">
      {/* Hero header */}
      <SafeAreaView edges={["top"]} style={styles.hero}>
        <View style={styles.heroTop}>
          <View style={styles.brandWrap}>
            <View style={styles.brandCircle}><Text style={styles.brandLetter}>{firstName.charAt(0).toUpperCase()}</Text></View>
          </View>
          <View style={styles.availPill}>
            <Text style={[styles.availText, { color: online ? "#7DF7A8" : "rgba(255,255,255,0.7)" }]}>
              {online ? "● Available" : "● Offline"}
            </Text>
            <Switch
              testID="availability-toggle"
              value={online}
              onValueChange={toggle}
              trackColor={{ true: colors.success, false: "rgba(255,255,255,0.25)" }}
              thumbColor="#fff"
              accessibilityLabel={online ? "Go offline" : "Go online"}
            />
          </View>
        </View>
        <Text style={styles.greeting}>{greeting()}, {firstName}</Text>
        <Text style={styles.heroSub}>{online ? "You're live · matching jobs in real time" : "Go online to start receiving jobs"}</Text>
      </SafeAreaView>

      <ScrollView
        style={{ flex: 1, marginTop: -28 }}
        contentContainerStyle={{ paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.textDim} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Today snapshot card */}
        <View style={styles.alertWrap}>
          <View style={styles.snapshotCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.snapshotLabel}>EARNINGS TODAY</Text>
              <Text style={styles.snapshotValue}>{formatPrice(totalToday)}</Text>
            </View>
            <View style={styles.snapshotDivider} />
            <View style={{ flex: 1, alignItems: "flex-end" }}>
              <Text style={styles.snapshotLabel}>JOBS DONE</Text>
              <Text style={styles.snapshotValue}>{jobsCompleted}</Text>
            </View>
          </View>
        </View>

        {/* Tabs */}
        <View style={styles.tabWrap}>
          <TouchableOpacity testID="tab-jobs" onPress={() => setTab("jobs")} style={styles.tabBtn} accessibilityRole="tab" accessibilityState={{ selected: tab === "jobs" }}>
            <Text style={[styles.tabText, tab === "jobs" && styles.tabTextActive]}>My jobs</Text>
            <View style={[styles.tabUnderline, tab === "jobs" && styles.tabUnderlineActive]} />
          </TouchableOpacity>
          <TouchableOpacity testID="tab-earnings" onPress={() => setTab("earnings")} style={styles.tabBtn} accessibilityRole="tab" accessibilityState={{ selected: tab === "earnings" }}>
            <Text style={[styles.tabText, tab === "earnings" && styles.tabTextActive]}>Earnings</Text>
            <View style={[styles.tabUnderline, tab === "earnings" && styles.tabUnderlineActive]} />
          </TouchableOpacity>
        </View>

        {tab === "jobs" ? (
          loading ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
          ) : (
            <>
              {/* Incoming */}
              {(incoming.length > 0 || online) && (
                <Section title="Incoming requests" count={incoming.length} expanded={open.incoming} onToggle={() => toggleSection("incoming")}>
                  {incoming.length === 0 ? (
                    <Text style={styles.empty}>No new requests. Stay tuned!</Text>
                  ) : incoming.map((j, i) => (
                    <View key={j.id} style={[styles.row, i === incoming.length - 1 && { borderBottomWidth: 0 }]}>
                      <View style={styles.rowIcon}>
                        <Ionicons name="car-sport-outline" size={20} color={colors.primary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>{j.booking?.service || "Service"} <Text style={styles.rowMeta}>(#{j.booking_id.slice(-6)})</Text></Text>
                        <Text style={styles.rowSub} numberOfLines={1}>{j.booking?.address || j.booking?.location || "Customer location"}</Text>
                        <View style={styles.btnRow}>
                          <TouchableOpacity testID={`decline-${j.id}`} onPress={() => act(j.id, "decline")} style={[styles.smallBtn, styles.smallBtnGhost]} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Decline this job">
                            <Text style={styles.smallBtnGhostText}>Decline</Text>
                          </TouchableOpacity>
                          <TouchableOpacity testID={`accept-${j.id}`} onPress={() => act(j.id, "accept")} style={[styles.smallBtn, styles.smallBtnPrimary]} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={`Accept this job for ${formatPrice(j.booking?.price_kobo || 0)}`}>
                            <Text style={styles.smallBtnPrimaryText}>Accept{j.booking?.price_kobo ? ` · ${formatPrice(j.booking.price_kobo)}` : ""}</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    </View>
                  ))}
                </Section>
              )}

              {/* Active */}
              {active.length > 0 && (
                <Section title="In progress" count={active.length} expanded={open.active} onToggle={() => toggleSection("active")}>
                  {active.map((j, i) => (
                    <View key={j.id} style={[styles.row, i === active.length - 1 && { borderBottomWidth: 0 }]}>
                      <View style={styles.rowIcon}>
                        <Ionicons name="navigate-outline" size={20} color={colors.primary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>{j.booking?.service || "Service"} <Text style={styles.rowMeta}>(#{j.booking_id.slice(-6)})</Text></Text>
                        <Text style={styles.rowSub}>Status: <Text style={{ color: colors.primary, fontWeight: "700", textTransform: "uppercase" }}>{j.status.replace("_", " ")}</Text></Text>
                        <View style={styles.btnRow}>
                          {j.status === "accepted" && (
                            <TouchableOpacity testID={`start-${j.id}`} onPress={() => act(j.id, "start")} style={[styles.smallBtn, styles.smallBtnPrimary]} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Start the job">
                              <Text style={styles.smallBtnPrimaryText}>Start job</Text>
                            </TouchableOpacity>
                          )}
                          {(j.status === "started" || j.status === "en_route") && (
                            <TouchableOpacity
                              testID={`complete-${j.id}`}
                              onPress={() => act(j.id, "complete", j.booking?.price_kobo || 0)}
                              style={[styles.smallBtn, styles.smallBtnPrimary]}
                              activeOpacity={0.7}
                              accessibilityRole="button"
                              accessibilityLabel={`Complete this job for ${formatPrice(j.booking?.price_kobo || 0)}`}
                            >
                              <Text style={styles.smallBtnPrimaryText}>Complete job{j.booking?.price_kobo ? ` · ${formatPrice(j.booking.price_kobo)}` : ""}</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                    </View>
                  ))}
                </Section>
              )}

              {/* Completed today */}
              <Section title="Completed today" count={todayCompleted.length} expanded={open.today} onToggle={() => toggleSection("today")}>
                {todayCompleted.length === 0 ? (
                  <Text style={styles.empty}>No completed jobs yet today.</Text>
                ) : (
                  <>
                    {todayCompleted.map((j, i) => (
                      <View key={j.id} style={[styles.row, i === todayCompleted.length - 1 && { borderBottomWidth: 0 }]}>
                        <View style={styles.rowIcon}>
                          <Ionicons name="checkmark-circle" size={20} color={colors.success} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.rowTitle}>{j.booking?.service || "Service"} <Text style={styles.rowMeta}>(#{j.booking_id.slice(-6)})</Text></Text>
                          <Text style={styles.rowSub}>{j.booking?.address || j.booking?.location || "Customer location"}</Text>
                        </View>
                        <Text style={styles.rowAmount}>{formatPrice(j.price_paid_kobo || j.booking?.price_kobo || 0)}</Text>
                      </View>
                    ))}
                    <View style={styles.totalRow}>
                      <Text style={styles.totalLabel}>Total today:</Text>
                      <Text style={styles.totalValue}>{formatPrice(totalToday)}</Text>
                    </View>
                  </>
                )}
              </Section>
            </>
          )
        ) : (
          // Earnings tab — weekly chart
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>This week</Text>
              <Text style={styles.sectionCount}>{formatPrice(earnings?.week_kobo || 0)}</Text>
            </View>
            {!earnings ? (
              <ActivityIndicator color={colors.primary} style={{ padding: 32 }} />
            ) : (
              <View style={{ padding: 16, paddingTop: 0 }}>
                {(() => {
                  const max = Math.max(1, ...earnings.weekly.map((d) => d.amount_kobo));
                  return earnings.weekly.map((d) => (
                    <View key={d.date} style={styles.barRow}>
                      <Text style={styles.barDay}>{d.day}</Text>
                      <View style={styles.barTrack}>
                        <View style={[styles.barFill, { width: `${(d.amount_kobo / max) * 100}%` }]} />
                      </View>
                      <Text style={styles.barAmount}>{formatPrice(d.amount_kobo)}</Text>
                    </View>
                  ));
                })()}
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Lifetime earnings:</Text>
                  <Text style={styles.totalValue}>{formatPrice(totalAll)}</Text>
                </View>
                <TouchableOpacity testID="goto-earnings" onPress={() => router.push("/(provider)/earnings")} style={styles.linkRow} accessibilityRole="button" accessibilityLabel="Open full earnings breakdown">
                  <Text style={styles.link}>Full breakdown</Text>
                  <Ionicons name="chevron-forward" size={18} color={colors.primary} />
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function Section({ title, count, expanded, onToggle, children }: { title: string; count: number; expanded: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <TouchableOpacity
        onPress={onToggle}
        style={styles.sectionHeader}
        activeOpacity={0.7}
        testID={`section-${title.toLowerCase().replace(/\s/g, "-")}`}
        accessibilityRole="button"
        accessibilityLabel={`${title} (${count}) — ${expanded ? "tap to collapse" : "tap to expand"}`}
        accessibilityState={{ expanded }}
      >
        <Text style={styles.sectionTitle}>{title} <Text style={styles.sectionCount}>({count})</Text></Text>
        <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={20} color={colors.primary} />
      </TouchableOpacity>
      {expanded && <View>{children}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.primary, paddingHorizontal: 20, paddingBottom: 40 },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 4 },
  brandWrap: { flexDirection: "row", alignItems: "center" },
  brandCircle: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" },
  brandLetter: { color: "#fff", fontSize: 16, fontWeight: "900" },
  availPill: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 6, borderRadius: 100, backgroundColor: "rgba(255,255,255,0.18)", gap: 8 },
  availText: { fontWeight: "700", fontSize: 12, letterSpacing: 0.5 },
  greeting: { color: "#fff", fontSize: 28, fontWeight: "900", letterSpacing: -0.6, marginTop: 24 },
  heroSub: { color: "rgba(255,255,255,0.8)", fontSize: 13, marginTop: 6 },

  alertWrap: { paddingHorizontal: 20 },
  snapshotCard: { flexDirection: "row", backgroundColor: colors.surface, padding: 18, borderRadius: 16, shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3, alignItems: "center" },
  snapshotLabel: { color: colors.textDim, fontSize: 10, fontWeight: "800", letterSpacing: 1.2 },
  snapshotValue: { color: colors.text, fontSize: 24, fontWeight: "900", marginTop: 4, letterSpacing: -0.5 },
  snapshotDivider: { width: 1, height: 40, backgroundColor: colors.border, marginHorizontal: 16 },

  tabWrap: { flexDirection: "row", paddingHorizontal: 20, marginTop: 18, borderBottomWidth: 1, borderBottomColor: colors.border },
  tabBtn: { flex: 1, alignItems: "center", paddingVertical: 12 },
  tabText: { color: colors.textDim, fontSize: 15, fontWeight: "700" },
  tabTextActive: { color: colors.primary },
  tabUnderline: { height: 3, backgroundColor: "transparent", width: "100%", marginTop: 10, borderRadius: 3 },
  tabUnderlineActive: { backgroundColor: colors.primary },

  section: { marginHorizontal: 20, marginTop: 16, backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.borderSoft, overflow: "hidden" },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 16 },
  sectionTitle: { color: colors.primary, fontSize: 15, fontWeight: "800" },
  sectionCount: { color: colors.textDim, fontWeight: "600" },

  row: { flexDirection: "row", paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.borderSoft, gap: 12 },
  rowIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  rowTitle: { color: colors.text, fontSize: 14, fontWeight: "700" },
  rowMeta: { color: colors.textMuted, fontWeight: "500" },
  rowSub: { color: colors.textDim, fontSize: 12, marginTop: 3 },
  rowAmount: { color: colors.text, fontSize: 14, fontWeight: "800", alignSelf: "center" },

  btnRow: { flexDirection: "row", gap: 8, marginTop: 10, flexWrap: "wrap" },
  smallBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 100 },
  smallBtnGhost: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg },
  smallBtnGhostText: { color: colors.textDim, fontWeight: "700", fontSize: 12 },
  smallBtnPrimary: { backgroundColor: colors.primary },
  smallBtnPrimaryText: { color: colors.onPrimary, fontWeight: "800", fontSize: 12 },

  totalRow: { flexDirection: "row", justifyContent: "space-between", padding: 16, borderTopWidth: 1, borderTopColor: colors.borderSoft },
  totalLabel: { color: colors.text, fontWeight: "700", fontSize: 13 },
  totalValue: { color: colors.text, fontWeight: "800", fontSize: 14 },

  linkRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 12, paddingHorizontal: 4 },
  link: { color: colors.primary, fontWeight: "700", fontSize: 14 },

  empty: { color: colors.textDim, fontSize: 13, padding: 16, textAlign: "center" },

  // Earnings bars
  barRow: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 12 },
  barDay: { color: colors.textDim, fontSize: 12, fontWeight: "700", width: 28 },
  barTrack: { flex: 1, height: 10, backgroundColor: colors.surfaceAlt, borderRadius: 5, overflow: "hidden" },
  barFill: { height: "100%", backgroundColor: colors.primary, borderRadius: 5 },
  barAmount: { color: colors.text, fontSize: 12, fontWeight: "700", width: 80, textAlign: "right" },
});

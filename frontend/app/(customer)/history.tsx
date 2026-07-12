import { useEffect, useState, useCallback, useMemo } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, RefreshControl, Alert, ActivityIndicator, Platform } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, formatPrice } from "@/src/api";
import { Bookings as WebBookings, Booking as WebBooking } from "@/src/services/website";
import { SkelLine, SkelBox, SkelCircle, SkelGroup } from "@/src/components/Skeleton";

// Postgres (Netlify) is the single source of truth for service history —
// the same bookings the pro dispatch + admin console read.
type Booking = {
  booking_id: string;
  numeric_id?: number;
  service_name: string;
  status: string;
  price?: number;
  created_at?: string;
  provider_name?: string;
  cancellation_fee_kobo?: number | null;
};

type TimelineStep = { label: string; at: string | null; done: boolean; tone?: string };

function statusTone(s: string) {
  if (s === "completed") return colors.success;
  if (s === "cancelled") return colors.emergency;
  return colors.primary;
}
function statusLabel(s: string) {
  return s.replace("_", " ").toUpperCase();
}

export default function History() {
  const router = useRouter();
  const [items, setItems] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<"all" | "completed" | "active" | "cancelled">("all");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [timeline, setTimeline] = useState<Record<string, TimelineStep[]>>({});
  const [timelineLoading, setTimelineLoading] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);

  const load = useCallback(async () => {
    const websiteBookings: WebBooking[] = await WebBookings.mine().catch(() => []);
    const mapped: Booking[] = websiteBookings.map((b) => ({
      booking_id: b.id,
      numeric_id: b.numeric_id,
      service_name: b.service || "Service",
      status: b.status || "pending",
      price: b.price_kobo || undefined,
      created_at: b.created_at,
      provider_name: b.provider_name || undefined,
      cancellation_fee_kobo: b.cancellation_fee_kobo ?? null,
    }));
    mapped.sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
    setItems(mapped);
    setLoading(false);
    setRefreshing(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const loadTimeline = useCallback(async (b: Booking) => {
    setTimelineLoading(b.booking_id);
    try {
      const t = await WebBookings.track(b.booking_id);
      const bk = t?.booking || {};
      const job = t?.job || null;
      const steps: TimelineStep[] = [
        { label: "Request created", at: bk.created_at || b.created_at || null, done: true },
        { label: "Professional assigned", at: job?.accepted_at || null, done: !!job?.accepted_at },
        { label: "Work started", at: job?.started_at || null, done: !!job?.started_at },
        { label: "Completed", at: job?.completed_at || null, done: !!job?.completed_at, tone: colors.success },
      ];
      if (bk.status === "cancelled" || job?.cancelled_at) {
        steps.push({
          label: bk.cancellation_fee_kobo
            ? `Cancelled · ${formatPrice(Number(bk.cancellation_fee_kobo))} fee`
            : "Cancelled",
          at: bk.cancelled_at || job?.cancelled_at || null,
          done: true,
          tone: colors.emergency,
        });
      }
      setTimeline((m) => ({ ...m, [b.booking_id]: steps }));
    } catch {
      setTimeline((m) => ({ ...m, [b.booking_id]: [{ label: "Request created", at: b.created_at || null, done: true }] }));
    } finally {
      setTimelineLoading(null);
    }
  }, []);

  const toggleExpand = (b: Booking) => {
    if (expanded === b.booking_id) { setExpanded(null); return; }
    setExpanded(b.booking_id);
    if (!timeline[b.booking_id]) loadTimeline(b);
  };

  const confirmCancel = (b: Booking) => {
    const warning = "Cancellation may incur a 30% service charge.";
    const doCancel = async () => {
      setCancelling(b.booking_id);
      try {
        const res = await WebBookings.cancel(b.booking_id);
        const fee = Number(res?.fee_kobo || 0);
        const msg = fee > 0
          ? `A ${formatPrice(fee)} cancellation charge applies because a professional was already assigned.`
          : "Your request has been cancelled at no charge.";
        if (Platform.OS === "web") window.alert(`Request cancelled\n\n${msg}`);
        else Alert.alert("Request cancelled", msg);
        setTimeline((m) => { const { [b.booking_id]: _gone, ...rest } = m; return rest; });
        await load();
      } catch (e: any) {
        const err = e?.response?.data?.error || "Try again in a moment.";
        if (Platform.OS === "web") window.alert(`Could not cancel\n\n${err}`);
        else Alert.alert("Could not cancel", err);
      } finally {
        setCancelling(null);
      }
    };
    if (Platform.OS === "web") {
      // RN-web Alert.alert with buttons is a no-op — use a native confirm.
      if (window.confirm(`Cancel this request?\n\n${warning}`)) doCancel();
      return;
    }
    Alert.alert("Cancel this request?", warning, [
      { text: "Keep Request", style: "cancel" },
      { text: "Continue Cancellation", style: "destructive", onPress: doCancel },
    ]);
  };

  const filtered = useMemo(() => {
    if (filter === "all") return items;
    if (filter === "active") return items.filter(i => !["completed", "cancelled"].includes(i.status));
    return items.filter(i => i.status === filter);
  }, [items, filter]);

  const totalSpent = useMemo(() => items.filter(i => i.status === "completed").reduce((s, i) => s + (i.price || 0), 0), [items]);
  const totalCount = items.length;
  const completedCount = useMemo(() => items.filter(i => i.status === "completed").length, [items]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID="history-screen">
      {/* Navy hero with totals */}
      <SafeAreaView edges={["top"]} style={styles.hero}>
        <View style={styles.heroTop}>
          <TouchableOpacity
            onPress={() => router.back()}
            hitSlop={10}
            style={styles.backBtn}
            testID="history-back"
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="chevron-back" size={22} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.heroTitle}>Service history</Text>
          <View style={{ width: 36 }} />
        </View>
        <View style={styles.heroStats}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroLabel}>LIFETIME SPENT</Text>
            <Text style={styles.heroValue}>{formatPrice(totalSpent)}</Text>
          </View>
          <View style={styles.heroDivider} />
          <View style={{ flex: 1, alignItems: "flex-end" }}>
            <Text style={styles.heroLabel}>JOBS</Text>
            <Text style={styles.heroValue}>{completedCount}<Text style={styles.heroValueDim}>/{totalCount}</Text></Text>
          </View>
        </View>
      </SafeAreaView>

      <ScrollView
        contentContainerStyle={{ paddingTop: 20, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.textDim} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Filter chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
          {(["all", "active", "completed", "cancelled"] as const).map(f => {
            const active = filter === f;
            return (
              <TouchableOpacity
                key={f}
                testID={`filter-${f}`}
                onPress={() => setFilter(f)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`Filter bookings: ${f === "all" ? "All bookings" : f.charAt(0).toUpperCase() + f.slice(1)}`}
                accessibilityState={{ selected: active }}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && { color: colors.onPrimary }]}>{f === "all" ? "All" : f.charAt(0).toUpperCase() + f.slice(1)}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {loading ? (
          <SkelGroup>
            <View style={styles.list} testID="history-skeleton">
              {[0, 1, 2, 3].map((i) => (
                <View key={i} style={[styles.row, i !== 3 && styles.rowDivider]}>
                  <SkelCircle size={38} />
                  <View style={{ flex: 1, marginLeft: 12, gap: 6 }}>
                    <SkelLine w="80%" h={13} />
                    <SkelLine w="55%" h={11} />
                    <SkelBox w={80} h={18} br={100} mt={4} />
                  </View>
                  <View style={{ alignItems: "flex-end", gap: 6 }}>
                    <SkelLine w={60} h={13} />
                    <SkelLine w={20} h={11} />
                  </View>
                </View>
              ))}
            </View>
          </SkelGroup>
        ) : filtered.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="time-outline" size={36} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No bookings yet</Text>
            <Text style={styles.emptySub}>Your rescue history will appear here.</Text>
          </View>
        ) : (
          <View style={styles.list}>
            {filtered.map((b, i) => {
              const isOpen = expanded === b.booking_id;
              const canCancel = !["completed", "cancelled"].includes(b.status);
              const steps = timeline[b.booking_id];
              return (
                <View key={b.booking_id} style={i !== filtered.length - 1 ? styles.rowDivider : undefined}>
                  <TouchableOpacity
                    testID={`history-${b.booking_id}`}
                    onPress={() => toggleExpand(b)}
                    style={styles.row}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel={`Booking ${b.service_name}, status ${statusLabel(b.status).toLowerCase()}${b.price ? `, ${formatPrice(b.price)}` : ""}`}
                  >
                    <View style={styles.rowIcon}>
                      <Ionicons name="receipt-outline" size={20} color={colors.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{b.service_name}</Text>
                      <Text style={styles.rowSub}>
                        {b.created_at ? new Date(b.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : ""}
                        {b.provider_name ? ` · ${b.provider_name}` : ""}
                      </Text>
                      <View style={[styles.statusPill, { borderColor: statusTone(b.status) }]}>
                        <View style={[styles.statusDot, { backgroundColor: statusTone(b.status) }]} />
                        <Text style={[styles.statusText, { color: statusTone(b.status) }]}>{statusLabel(b.status)}</Text>
                      </View>
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      <Text style={styles.rowAmount}>{b.price ? formatPrice(b.price) : "—"}</Text>
                      <Ionicons name={isOpen ? "chevron-up" : "chevron-down"} size={16} color={colors.textMuted} style={{ marginTop: 6 }} />
                    </View>
                  </TouchableOpacity>

                  {isOpen ? (
                    <View style={styles.expandBox}>
                      {timelineLoading === b.booking_id && !steps ? (
                        <ActivityIndicator color={colors.primary} style={{ marginVertical: 12 }} />
                      ) : (
                        (steps || []).map((st, si) => (
                          <View key={si} style={styles.timelineRow}>
                            <View style={styles.timelineRail}>
                              <View style={[styles.timelineDot, { backgroundColor: st.done ? (st.tone || colors.primary) : colors.border }]} />
                              {si !== (steps || []).length - 1 ? <View style={styles.timelineLine} /> : null}
                            </View>
                            <View style={{ flex: 1, paddingBottom: 12 }}>
                              <Text style={[styles.timelineLabel, !st.done && { color: colors.textMuted }]}>{st.label}</Text>
                              {st.at ? (
                                <Text style={styles.timelineTime}>{new Date(st.at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</Text>
                              ) : null}
                            </View>
                          </View>
                        ))
                      )}
                      {canCancel ? (
                        <TouchableOpacity
                          testID={`cancel-${b.booking_id}`}
                          onPress={() => confirmCancel(b)}
                          disabled={cancelling === b.booking_id}
                          style={styles.cancelBtn}
                          activeOpacity={0.8}
                        >
                          {cancelling === b.booking_id ? (
                            <ActivityIndicator color={colors.emergency} size="small" />
                          ) : (
                            <>
                              <Ionicons name="close-circle-outline" size={15} color={colors.emergency} />
                              <Text style={styles.cancelBtnText}>Cancel request</Text>
                            </>
                          )}
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.primary, paddingHorizontal: 16, paddingBottom: 22 },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 4 },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" },
  heroTitle: { color: "#fff", fontSize: 16, fontWeight: "700" },
  heroStats: { flexDirection: "row", alignItems: "center", marginTop: 26 },
  heroLabel: { color: "rgba(255,255,255,0.78)", fontSize: 10, fontWeight: "800", letterSpacing: 1.2 },
  heroValue: { color: "#fff", fontSize: 26, fontWeight: "900", marginTop: 4, letterSpacing: -0.6 },
  heroValueDim: { color: "rgba(255,255,255,0.6)", fontSize: 18, fontWeight: "700" },
  heroDivider: { width: 1, height: 36, backgroundColor: "rgba(255,255,255,0.2)", marginHorizontal: 16 },

  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 100, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.textDim, fontWeight: "700", fontSize: 12 },

  list: { marginHorizontal: 20, marginTop: 14, backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.borderSoft, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "flex-start", paddingHorizontal: 14, paddingVertical: 14, gap: 12 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  rowIcon: { width: 38, height: 38, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  rowTitle: { color: colors.text, fontSize: 14, fontWeight: "700" },
  rowSub: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  rowAmount: { color: colors.text, fontSize: 14, fontWeight: "800" },
  statusPill: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 100, borderWidth: 1, alignSelf: "flex-start", marginTop: 6 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 9, fontWeight: "800", letterSpacing: 0.5 },

  empty: { padding: 60, alignItems: "center", gap: 8 },
  emptyTitle: { color: colors.text, fontSize: 15, fontWeight: "700", marginTop: 8 },
  emptySub: { color: colors.textDim, fontSize: 13, textAlign: "center" },

  // Expanded timeline + cancellation
  expandBox: { paddingHorizontal: 16, paddingBottom: 14, paddingTop: 2, backgroundColor: colors.surfaceAlt },
  timelineRow: { flexDirection: "row", gap: 10 },
  timelineRail: { alignItems: "center", width: 14 },
  timelineDot: { width: 10, height: 10, borderRadius: 5, marginTop: 3 },
  timelineLine: { flex: 1, width: 2, backgroundColor: colors.border, marginTop: 2 },
  timelineLabel: { color: colors.text, fontSize: 13, fontWeight: "700" },
  timelineTime: { color: colors.textDim, fontSize: 11, marginTop: 1 },
  cancelBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
    borderWidth: 1, borderColor: colors.emergency, borderRadius: 100,
    paddingVertical: 10, marginTop: 6,
  },
  cancelBtnText: { color: colors.emergency, fontSize: 13, fontWeight: "800" },
});

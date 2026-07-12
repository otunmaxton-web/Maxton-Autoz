import { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, ActivityIndicator, Alert, Linking } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/src/api";
import { Pro, kobo, type ProJob, type ProAvailableOffer } from "@/src/services/website";

const STATUS_STYLE: Record<string, { bg: string; fg: string; label: string }> = {
  offered: { bg: "#fef3c7", fg: "#92400e", label: "NEW" },
  accepted: { bg: "#dbeafe", fg: "#1e40af", label: "ACCEPTED" },
  en_route: { bg: "#e0e7ff", fg: "#3730a3", label: "EN ROUTE" },
  arrived: { bg: "#ede9fe", fg: "#5b21b6", label: "ARRIVED" },
  started: { bg: "#dcfce7", fg: "#14532d", label: "WORKING" },
  completed: { bg: "#d1fae5", fg: "#065f46", label: "DONE" },
  declined: { bg: "#fee2e2", fg: "#991b1b", label: "DECLINED" },
  cancelled: { bg: "#f3f4f6", fg: "#4b5563", label: "CANCELLED" },
};

function relTime(iso: string | null): string {
  if (!iso) return "just now";
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.round(diff / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

export default function ProJobs() {
  const router = useRouter();
  const [jobs, setJobs] = useState<ProJob[]>([]);
  const [offers, setOffers] = useState<ProAvailableOffer[]>([]);
  // offlineReason is one of "offline" | "not_approved" | "" (empty means ready)
  const [offlineReason, setOfflineReason] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actingId, setActingId] = useState<number | null>(null);
  const [claimingBooking, setClaimingBooking] = useState<number | null>(null);
  const [filter, setFilter] = useState<string>("active");
  const [fetchedAt, setFetchedAt] = useState<number>(Date.now());
  const [nowTick, setNowTick] = useState<number>(Date.now());

  const load = useCallback(async () => {
    try {
      const [rows, avail] = await Promise.all([
        Pro.jobs().catch(() => [] as ProJob[]),
        Pro.availableJobs().catch(() => ({ offers: [] as ProAvailableOffer[], reason: "", online: false, status: "" })),
      ]);
      setJobs(rows);
      setOffers(avail.offers || []);
      setOfflineReason(avail.reason || "");
      setFetchedAt(Date.now());
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Poll for new offers every 5s while the screen is focused (HTTP long-poll
  // dispatch — upgrades to Pusher/Ably WebSockets when keys are provided).
  useEffect(() => {
    const t = setInterval(() => { load(); }, 5_000);
    return () => clearInterval(t);
  }, [load]);

  // 1s ticker drives the per-offer broadcast countdown chips.
  useEffect(() => {
    if (offers.length === 0) return;
    const t = setInterval(() => setNowTick(Date.now()), 1_000);
    return () => clearInterval(t);
  }, [offers.length]);

  /** Seconds left in this offer's current broadcast round (client-side). */
  const countdownFor = (offer: ProAvailableOffer): number => {
    const elapsed = Math.floor((nowTick - fetchedAt) / 1000);
    return Math.max(0, (offer.expires_in_seconds || 60) - elapsed);
  };

  const act = async (job: ProJob, action: "accept" | "decline" | "en_route" | "arrived" | "start" | "complete" | "cancel") => {
    if (action === "decline" || action === "cancel") {
      const ok = typeof window !== "undefined" ? window.confirm(`${action === "decline" ? "Decline" : "Cancel"} job #${job.job_id}?`) : true;
      if (!ok) return;
    }
    setActingId(job.job_id);
    try {
      const r = await Pro.jobAction(job.job_id, action);
      Alert.alert("Updated", `Job status: ${r.status}`);
      await load();
    } catch (e: any) {
      Alert.alert("Error", e?.response?.data?.error || "Failed to update job");
    } finally {
      setActingId(null);
    }
  };

  const claim = async (offer: ProAvailableOffer) => {
    setClaimingBooking(offer.booking_id);
    try {
      await Pro.claimJob(offer.booking_id);
      // Optimistic: drop from offers list, refetch jobs so the accepted card shows up.
      setOffers((prev) => prev.filter((o) => o.booking_id !== offer.booking_id));
      await load();
      Alert.alert("Job accepted", `You're now assigned to ${offer.customer_name || "the customer"}. Head to Jobs → Accepted to start.`);
    } catch (e: any) {
      const err = e?.response?.data?.error;
      if (err === "already_claimed") {
        Alert.alert("Too late", "Another pro claimed this request first.");
        setOffers((prev) => prev.filter((o) => o.booking_id !== offer.booking_id));
      } else if (err === "offline") {
        Alert.alert("You're offline", "Go online from the Home tab to accept jobs.");
      } else if (err === "not_approved") {
        Alert.alert("Verification pending", "Admin must approve your KYC before you can accept jobs.");
      } else {
        Alert.alert("Could not accept", err || "Try again in a moment.");
      }
    } finally {
      setClaimingBooking(null);
    }
  };

  const filtered = jobs.filter((j) => {
    if (filter === "active") return ["offered", "accepted", "en_route", "arrived", "started"].includes(j.status);
    if (filter === "completed") return j.status === "completed";
    return true;
  });

  if (loading) return <SafeAreaView style={s.c}><View style={s.center}><ActivityIndicator color={colors.warning} /></View></SafeAreaView>;

  return (
    <SafeAreaView style={s.c} testID="pro-jobs">
      <View style={s.header}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={s.h1}>Jobs</Text>
          {!offlineReason ? (
            <View style={s.livePill}>
              <View style={s.liveDot} />
              <Text style={s.liveText}>LIVE</Text>
            </View>
          ) : null}
        </View>
        <View style={s.filterRow}>
          {["active", "completed", "all"].map(f => (
            <TouchableOpacity key={f} testID={`pro-jobs-filter-${f}`} onPress={() => setFilter(f)} style={[s.filterBtn, filter === f && s.filterBtnActive]}>
              <Text style={[s.filterText, filter === f && { color: "#fff" }]}>{f.toUpperCase()}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.warning} />}>
        {/* NEW OFFERS BROADCAST SECTION */}
        <View style={s.sectionHead}>
          <Ionicons name="notifications-outline" size={13} color={colors.textDim} />
          <Text style={s.sectionTitle}>NEW REQUESTS  {offers.length > 0 ? `(${offers.length})` : ""}</Text>
        </View>

        {offlineReason === "offline" ? (
          <TouchableOpacity onPress={() => router.push("/(provider)")} style={s.offlineCard} testID="offline-nudge">
            <Ionicons name="power-outline" size={24} color={colors.warning} />
            <View style={{ flex: 1 }}>
              <Text style={s.offlineTitle}>You&apos;re offline</Text>
              <Text style={s.offlineSub}>Tap Go Online on the Home tab to start receiving new requests.</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textDim} />
          </TouchableOpacity>
        ) : offlineReason === "not_approved" ? (
          <TouchableOpacity onPress={() => router.push("/(provider)/verification")} style={s.offlineCard} testID="verification-nudge">
            <Ionicons name="shield-outline" size={24} color={colors.warning} />
            <View style={{ flex: 1 }}>
              <Text style={s.offlineTitle}>Verification pending</Text>
              <Text style={s.offlineSub}>Complete KYC & get admin approval to start receiving requests.</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textDim} />
          </TouchableOpacity>
        ) : offers.length === 0 ? (
          <View style={s.smallEmpty}>
            <Ionicons name="hourglass-outline" size={22} color={colors.textDim} />
            <Text style={s.smallEmptyText}>No new requests right now.</Text>
            <Text style={s.smallEmptySub}>Auto-refreshing every 5s. You&apos;ll see any incoming booking here.</Text>
          </View>
        ) : (
          offers.map((offer) => (
            <View key={offer.booking_id} style={[s.card, s.offerCard]} testID={`offer-${offer.booking_id}`}>
              <View style={s.cardHead}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <View style={s.newPill}>
                    <View style={s.newDot} />
                    <Text style={s.newPillText}>NEW REQUEST</Text>
                  </View>
                  <Text style={s.jobId}>#{offer.booking_ref}</Text>
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  {(() => {
                    const left = countdownFor(offer);
                    return (
                      <View style={[s.timerPill, left <= 10 && { backgroundColor: "rgba(239,68,68,0.15)" }]}>
                        <Ionicons name="timer-outline" size={10} color={left <= 10 ? "#EF4444" : colors.warning} />
                        <Text style={[s.timerText, left <= 10 && { color: "#EF4444" }]}>
                          {left > 0 ? `${left}s` : "expanding…"}
                        </Text>
                      </View>
                    );
                  })()}
                  {offer.distance_km !== null ? (
                    <View style={s.distPill}>
                      <Ionicons name="navigate-outline" size={10} color={colors.warning} />
                      <Text style={s.distText}>{offer.distance_km} km</Text>
                    </View>
                  ) : null}
                </View>
              </View>

              <Text style={s.custName}>{offer.customer_name || "New customer"}</Text>
              <View style={s.row}><Ionicons name="cube-outline" size={13} color={colors.textDim} /><Text style={s.rowText}>{offer.service || "Service"}</Text></View>
              {offer.vehicle ? <View style={s.row}><Ionicons name="car-outline" size={13} color={colors.textDim} /><Text style={s.rowText}>{offer.vehicle}</Text></View> : null}
              <View style={s.row}>
                <Ionicons name="location-outline" size={13} color={colors.textDim} />
                <Text style={s.rowText} numberOfLines={2}>{offer.address || offer.location || "No location yet"}</Text>
              </View>
              <View style={s.row}>
                <Ionicons name="time-outline" size={13} color={colors.textDim} />
                <Text style={s.rowText}>
                  {offer.preferred_date || "ASAP"} {offer.preferred_time || ""} · Requested {relTime(offer.created_at)}
                </Text>
              </View>
              {offer.notes ? <Text style={s.notes}>“{offer.notes}”</Text> : null}

              {offer.expected_payout_kobo !== null ? (
                <View style={s.priceRow}>
                  <View>
                    <Text style={s.priceLabel}>ESTIMATED PAYOUT</Text>
                    <Text style={s.priceValue}>{kobo(offer.expected_payout_kobo)}</Text>
                  </View>
                  <View>
                    <Text style={s.priceLabelR}>PLATFORM FEE</Text>
                    <Text style={s.priceValueR}>{kobo(offer.platform_fee_kobo || 0)}</Text>
                  </View>
                </View>
              ) : (
                <View style={s.quotePill}>
                  <Ionicons name="calculator-outline" size={12} color={colors.textDim} />
                  <Text style={s.quoteText}>Custom quote — negotiate with customer on arrival</Text>
                </View>
              )}

              <View style={s.actions}>
                {offer.customer_phone ? (
                  <TouchableOpacity onPress={() => Linking.openURL(`tel:${offer.customer_phone}`)} style={[s.btn, s.btnGhost]}>
                    <Ionicons name="call" size={14} color={colors.text} />
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                  testID={`claim-${offer.booking_id}`}
                  disabled={claimingBooking === offer.booking_id}
                  onPress={() => claim(offer)}
                  style={[s.btn, s.btnPrimary]}
                >
                  <Text style={s.btnPrimaryText}>
                    {claimingBooking === offer.booking_id ? "Accepting…" : "Accept this job"}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}

        {/* ASSIGNED JOBS SECTION */}
        <View style={[s.sectionHead, { marginTop: 20 }]}>
          <Ionicons name="briefcase-outline" size={13} color={colors.textDim} />
          <Text style={s.sectionTitle}>YOUR JOBS  {filtered.length > 0 ? `(${filtered.length})` : ""}</Text>
        </View>

        {filtered.length === 0 ? (
          <View style={s.smallEmpty}>
            <Ionicons name="clipboard-outline" size={22} color={colors.textDim} />
            <Text style={s.smallEmptyText}>No {filter === "all" ? "" : filter + " "}jobs yet.</Text>
            <Text style={s.smallEmptySub}>Accepted requests will show up here.</Text>
          </View>
        ) : filtered.map((job) => {
          const st = STATUS_STYLE[job.status] || STATUS_STYLE.offered;
          return (
            <View key={job.job_id} style={s.card} testID={`pro-job-${job.job_id}`}>
              <View style={s.cardHead}>
                <Text style={s.jobId}>#{job.job_id}</Text>
                <View style={[s.pill, { backgroundColor: st.bg }]}>
                  <Text style={[s.pillText, { color: st.fg }]}>{st.label}</Text>
                </View>
              </View>
              <Text style={s.custName}>{job.customer_name || "Customer"}</Text>
              <View style={s.row}><Ionicons name="call-outline" size={13} color={colors.textDim} /><Text style={s.rowText}>{job.customer_phone || "—"}</Text></View>
              <View style={s.row}><Ionicons name="car-outline" size={13} color={colors.textDim} /><Text style={s.rowText}>{[job.vehicle_year, job.vehicle_make, job.vehicle_model].filter(Boolean).join(" ")} · {job.service}</Text></View>
              <View style={s.row}><Ionicons name="location-outline" size={13} color={colors.textDim} /><Text style={s.rowText} numberOfLines={2}>{job.address || job.location || "No location"}</Text></View>
              {job.booking_notes ? <Text style={s.notes}>“{job.booking_notes}”</Text> : null}

              <View style={s.priceRow}>
                <View>
                  <Text style={s.priceLabel}>YOUR PAYOUT</Text>
                  <Text style={s.priceValue}>{kobo(job.expected_payout_kobo)}</Text>
                </View>
                <View>
                  <Text style={s.priceLabelR}>PLATFORM FEE</Text>
                  <Text style={s.priceValueR}>{kobo(job.platform_fee_kobo)}</Text>
                </View>
              </View>

              <View style={s.actions}>
                {job.status === "offered" && (
                  <>
                    <TouchableOpacity testID={`pro-job-decline-${job.job_id}`} disabled={actingId === job.job_id} onPress={() => act(job, "decline")} style={[s.btn, s.btnGhost]}><Text style={s.btnGhostText}>Decline</Text></TouchableOpacity>
                    <TouchableOpacity testID={`pro-job-accept-${job.job_id}`} disabled={actingId === job.job_id} onPress={() => act(job, "accept")} style={[s.btn, s.btnPrimary]}><Text style={s.btnPrimaryText}>{actingId === job.job_id ? "…" : "Accept"}</Text></TouchableOpacity>
                  </>
                )}
                {job.status === "accepted" && (
                  <TouchableOpacity disabled={actingId === job.job_id} onPress={() => act(job, "en_route")} style={[s.btn, s.btnPrimary]}><Text style={s.btnPrimaryText}>I&apos;m on my way</Text></TouchableOpacity>
                )}
                {job.status === "en_route" && (
                  <TouchableOpacity disabled={actingId === job.job_id} onPress={() => act(job, "arrived")} style={[s.btn, s.btnPrimary]}><Text style={s.btnPrimaryText}>I&apos;ve arrived</Text></TouchableOpacity>
                )}
                {job.status === "arrived" && (
                  <TouchableOpacity disabled={actingId === job.job_id} onPress={() => act(job, "start")} style={[s.btn, s.btnPrimary]}><Text style={s.btnPrimaryText}>Start work</Text></TouchableOpacity>
                )}
                {job.status === "started" && (
                  <TouchableOpacity disabled={actingId === job.job_id} onPress={() => act(job, "complete")} style={[s.btn, s.btnPrimary]}><Text style={s.btnPrimaryText}>Complete</Text></TouchableOpacity>
                )}
                {["accepted", "en_route", "arrived", "started"].includes(job.status) && job.customer_phone ? (
                  <TouchableOpacity onPress={() => Linking.openURL(`tel:${job.customer_phone}`)} style={[s.btn, s.btnGhost]}><Ionicons name="call" size={14} color={colors.text} /></TouchableOpacity>
                ) : null}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8, borderBottomWidth: 1, borderColor: colors.borderSoft },
  h1: { color: colors.text, fontSize: 24, fontWeight: "800" },
  livePill: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 100, backgroundColor: "#dcfce7", borderWidth: 1, borderColor: "#86efac" },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#16a34a" },
  liveText: { fontSize: 9, fontWeight: "900", color: "#166534", letterSpacing: 0.6 },
  filterRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  filterBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 100, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  filterBtnActive: { backgroundColor: colors.warning, borderColor: colors.warning },
  filterText: { color: colors.textDim, fontWeight: "800", fontSize: 10, letterSpacing: 1 },

  sectionHead: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 4, paddingBottom: 8 },
  sectionTitle: { color: colors.textDim, fontSize: 11, fontWeight: "900", letterSpacing: 1 },

  smallEmpty: { alignItems: "center", paddingVertical: 22, paddingHorizontal: 20 },
  smallEmptyText: { color: colors.text, fontWeight: "700", fontSize: 13, marginTop: 8 },
  smallEmptySub: { color: colors.textDim, fontSize: 11, marginTop: 4, textAlign: "center" },

  offlineCard: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.warning, borderRadius: 14, padding: 14, marginBottom: 10 },
  offlineTitle: { color: colors.text, fontSize: 14, fontWeight: "800" },
  offlineSub: { color: colors.textDim, fontSize: 12, marginTop: 2 },

  card: { backgroundColor: colors.surface, borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: colors.border },
  offerCard: { borderColor: colors.warning, borderWidth: 1.5 },
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  jobId: { color: colors.textDim, fontFamily: "monospace", fontSize: 11 },
  newPill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 100, backgroundColor: "#fef3c7" },
  newDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#92400e" },
  newPillText: { fontSize: 9, fontWeight: "900", color: "#92400e", letterSpacing: 0.8 },
  distPill: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 100, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.borderSoft },
  distText: { color: colors.text, fontSize: 10, fontWeight: "800" },
  timerPill: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 100, backgroundColor: "rgba(245,158,11,0.12)", borderWidth: 1, borderColor: "rgba(245,158,11,0.3)" },
  timerText: { color: colors.warning, fontSize: 10, fontWeight: "800", fontVariant: ["tabular-nums"] },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 100 },
  pillText: { fontSize: 9, fontWeight: "800", letterSpacing: 0.8 },
  custName: { color: colors.text, fontSize: 17, fontWeight: "800", marginTop: 6 },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 6, marginTop: 4 },
  rowText: { color: colors.textDim, fontSize: 12, flex: 1 },
  notes: { color: colors.textDim, fontStyle: "italic", fontSize: 12, marginTop: 8 },
  priceRow: { flexDirection: "row", justifyContent: "space-between", backgroundColor: colors.bg, padding: 10, borderRadius: 8, marginTop: 12, borderWidth: 1, borderColor: colors.borderSoft },
  priceLabel: { color: colors.textDim, fontSize: 9, fontWeight: "800", letterSpacing: 1 },
  priceValue: { color: colors.success, fontSize: 18, fontWeight: "900" },
  priceLabelR: { color: colors.textDim, fontSize: 9, fontWeight: "800", letterSpacing: 1, textAlign: "right" },
  priceValueR: { color: colors.textDim, fontSize: 14, fontWeight: "700", textAlign: "right" },
  quotePill: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: colors.bg, borderRadius: 8, borderWidth: 1, borderColor: colors.borderSoft },
  quoteText: { color: colors.textDim, fontSize: 11, fontStyle: "italic" },
  actions: { flexDirection: "row", gap: 8, marginTop: 12 },
  btn: { flex: 1, paddingVertical: 11, borderRadius: 100, alignItems: "center", justifyContent: "center" },
  btnPrimary: { backgroundColor: colors.warning },
  btnPrimaryText: { color: "#fff", fontWeight: "800", fontSize: 13 },
  btnGhost: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, flex: 0.3 },
  btnGhostText: { color: colors.text, fontWeight: "800", fontSize: 13 },
});

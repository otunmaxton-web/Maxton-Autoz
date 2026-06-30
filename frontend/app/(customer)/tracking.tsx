/**
 * Customer — Live Tracking (Phase 3.B redesign).
 *
 * 9-status timeline mapped from any backend status:
 *   1. Pending                — booking placed, awaiting confirmation
 *   2. Payment Pending        — confirmation pending payment
 *   3. Confirmed              — payment received, awaiting dispatch
 *   4. Tech Assigned          — provider matched
 *   5. En Route               — provider heading to you
 *   6. Arrived                — provider on-site
 *   7. Work In Progress       — service being performed
 *   8. Completed              — service finished
 *   9. Closed                 — paid, settled, archived
 *
 * Polish (Phase 5):
 *   • Skeleton loader on first paint
 *   • Pulsing dot on the active step (react-native-reanimated)
 *   • Live technician location card with ETA + distance estimate
 */
import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet, Alert, Linking, Platform, ScrollView, Animated, Easing,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";
import { Ionicons } from "@expo/vector-icons";
import { api, colors, formatPrice } from "@/src/api";
import { usePollingValue } from "@/src/utils/usePollingValue";

/* ── 9-step timeline ───────────────────────────────────────────────── */
type StepKey =
  | "pending"
  | "payment_pending"
  | "confirmed"
  | "tech_assigned"
  | "en_route"
  | "arrived"
  | "in_progress"
  | "completed"
  | "closed";

const STATUS_STEPS: { key: StepKey; label: string; sub: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: "pending",          label: "Pending",            sub: "Booking placed, awaiting confirmation",  icon: "time-outline" },
  { key: "payment_pending",  label: "Payment Pending",    sub: "Awaiting payment to confirm",            icon: "card-outline" },
  { key: "confirmed",        label: "Confirmed",          sub: "Payment received, dispatch starting",    icon: "checkmark-done-outline" },
  { key: "tech_assigned",    label: "Tech Assigned",      sub: "Provider matched and on standby",        icon: "person-outline" },
  { key: "en_route",         label: "En Route",           sub: "Heading to your location",               icon: "car-outline" },
  { key: "arrived",          label: "Arrived",            sub: "Provider is on-site",                    icon: "location-outline" },
  { key: "in_progress",      label: "Work In Progress",   sub: "Service is being performed",             icon: "construct-outline" },
  { key: "completed",        label: "Completed",          sub: "Work finished",                          icon: "checkmark-circle-outline" },
  { key: "closed",           label: "Closed",             sub: "Booking settled",                        icon: "lock-closed-outline" },
];

/** Map any backend status → one of our 9 canonical steps. */
function resolveStep(bkg: any): StepKey {
  if (!bkg) return "pending";
  const raw = String(bkg.status || "").toLowerCase();
  const paid = bkg.payment_status === "paid";

  if (raw === "closed" || raw === "settled") return "closed";
  if (raw === "completed") return "completed";
  if (raw === "in_progress" || raw === "started" || raw === "work_in_progress") return "in_progress";
  if (raw === "arrived") return "arrived";
  if (raw === "en_route") return "en_route";
  if (raw === "assigned" || raw === "tech_assigned" || raw === "accepted" || raw === "searching") return "tech_assigned";
  if (raw === "confirmed") return "confirmed";

  // Pending phase splits by payment state.
  return paid ? "confirmed" : (bkg.payment_required === false ? "pending" : "payment_pending");
}

/* ── Pulsing dot for the active step ───────────────────────────────── */
function PulseDot() {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(0.6)).current;
  useEffect(() => {
    Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(scale, { toValue: 2.2, duration: 1100, easing: Easing.out(Easing.ease), useNativeDriver: true }),
          Animated.timing(scale, { toValue: 1, duration: 0, useNativeDriver: true }),
        ]),
        Animated.sequence([
          Animated.timing(opacity, { toValue: 0, duration: 1100, easing: Easing.out(Easing.ease), useNativeDriver: true }),
          Animated.timing(opacity, { toValue: 0.6, duration: 0, useNativeDriver: true }),
        ]),
      ]),
    ).start();
  }, [scale, opacity]);
  return (
    <View style={styles.pulseWrap} pointerEvents="none">
      <Animated.View style={[styles.pulseRing, { transform: [{ scale }], opacity }]} />
      <View style={styles.pulseCore} />
    </View>
  );
}

/* ── Skeleton loader ───────────────────────────────────────────────── */
function Skeleton() {
  const shimmer = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(shimmer, { toValue: 1, duration: 800, useNativeDriver: true }),
        Animated.timing(shimmer, { toValue: 0.4, duration: 800, useNativeDriver: true }),
      ]),
    ).start();
  }, [shimmer]);
  const Bar = ({ w, h = 14, mt = 0, br = 8 }: { w: number | string; h?: number; mt?: number; br?: number }) => (
    <Animated.View style={{ width: w as any, height: h, marginTop: mt, borderRadius: br, backgroundColor: colors.surfaceAlt, opacity: shimmer }} />
  );
  return (
    <View style={styles.c} testID="tracking-skeleton">
      <SafeAreaView edges={["top"]} style={styles.hero}>
        <View style={styles.heroTop}>
          <View style={[styles.backBtn, { backgroundColor: "rgba(255,255,255,0.2)" }]} />
          <View style={{ width: 110, height: 16, backgroundColor: "rgba(255,255,255,0.18)", borderRadius: 6 }} />
          <View style={[styles.callBtn, { backgroundColor: "rgba(255,255,255,0.2)" }]} />
        </View>
        <View style={{ height: 14, width: 180, backgroundColor: "rgba(255,255,255,0.18)", borderRadius: 6, marginTop: 28, alignSelf: "center" }} />
        <View style={{ height: 64, width: 120, backgroundColor: "rgba(255,255,255,0.18)", borderRadius: 12, marginTop: 8, alignSelf: "center" }} />
      </SafeAreaView>
      <View style={{ padding: 20, gap: 12 }}>
        <View style={styles.timelineCard}>
          <Bar w={60} h={11} />
          <Bar w="70%" mt={16} />
          <Bar w="55%" mt={14} />
          <Bar w="65%" mt={14} />
          <Bar w="50%" mt={14} />
        </View>
        <View style={styles.providerCard}>
          <View style={[styles.avatar, { backgroundColor: colors.surfaceAlt }]} />
          <View style={{ flex: 1, marginLeft: 12, gap: 6 }}>
            <Bar w={140} />
            <Bar w={90} h={11} />
          </View>
        </View>
      </View>
    </View>
  );
}

export default function Tracking() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const router = useRouter();
  const [eta, setEta] = useState(0);

  const fetcher = useCallback(async () => {
    const res = await api.get(`/bookings/${bookingId}`);
    return res.data;
  }, [bookingId]);

  const { data: bkg } = usePollingValue<any>(fetcher, {
    intervalMs: 5_000,
    enabled: !!bookingId,
    onSuccess: (d: any) => {
      setEta((prev) => (prev > 0 ? prev : d?.eta_min || 0));
    },
  });

  // Local minute-by-minute ETA countdown (visual smoothing between polls).
  useEffect(() => {
    if (!bkg) return;
    const e = setInterval(() => setEta((p) => Math.max(0, p - 1)), 60_000);
    return () => clearInterval(e);
  }, [bkg]);

  const pay = async () => {
    try {
      const res = await api.post("/payments/create-checkout", { booking_id: bookingId, amount: bkg.price });
      if (Platform.OS === "web") (window as any).location.href = res.data.checkout_url;
      else await WebBrowser.openBrowserAsync(res.data.checkout_url);
    } catch (e: any) {
      Alert.alert("Payment failed", e?.response?.data?.detail || "Try again");
    }
  };

  const cancel = async () => {
    Alert.alert("Cancel request?", "Are you sure you want to cancel this rescue?", [
      { text: "Keep it" },
      { text: "Cancel", style: "destructive", onPress: async () => {
        await api.post(`/bookings/${bookingId}/cancel`);
        router.replace("/(customer)/home");
      } },
    ]);
  };

  const currentStep = useMemo(() => resolveStep(bkg), [bkg]);
  const currentStepIdx = useMemo(() => STATUS_STEPS.findIndex((s) => s.key === currentStep), [currentStep]);
  const isCompleted = currentStep === "completed" || currentStep === "closed";
  const isPaid = bkg?.payment_status === "paid";
  const heroLabel = useMemo(() => {
    if (currentStep === "completed") return "Service complete";
    if (currentStep === "closed") return "Booking closed";
    return STATUS_STEPS[currentStepIdx]?.label || "Tracking";
  }, [currentStep, currentStepIdx]);

  if (!bkg) return <Skeleton />;

  const techName = bkg.provider_name || (bkg.provider_id ? "Maxton Pro" : "Searching for nearest pro");
  const techDistanceKm = bkg.distance_km ?? bkg.provider_distance_km ?? null;

  return (
    <View style={styles.c} testID="tracking-screen">
      {/* Navy hero with status */}
      <SafeAreaView edges={["top"]} style={styles.hero}>
        <View style={styles.heroTop}>
          <TouchableOpacity
            onPress={() => router.replace("/(customer)/home")}
            hitSlop={10}
            style={styles.backBtn}
            testID="tracking-back"
            accessibilityRole="button"
            accessibilityLabel="Back to home"
          >
            <Ionicons name="chevron-back" size={22} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.heroTitle}>Live tracking</Text>
          <TouchableOpacity
            hitSlop={10}
            style={styles.callBtn}
            onPress={() => Linking.openURL("tel:5550101")}
            testID="call-pro"
            accessibilityRole="button"
            accessibilityLabel="Call your assigned provider"
          >
            <Ionicons name="call" size={18} color="#fff" />
          </TouchableOpacity>
        </View>

        <Text style={styles.heroStatus}>{heroLabel}</Text>
        <View style={styles.heroEtaRow}>
          {!isCompleted ? (
            currentStep === "arrived" ? (
              <Text style={styles.heroEtaValue}>Here</Text>
            ) : (
              <>
                <Text style={styles.heroEtaValue}>{eta || "—"}</Text>
                <Text style={styles.heroEtaUnit}>{eta ? "min away" : "calculating"}</Text>
              </>
            )
          ) : (
            <Text style={styles.heroEtaValue}>✓</Text>
          )}
        </View>

        {/* Step pills under hero */}
        <View style={styles.stepPillRow}>
          <View style={styles.stepPill}>
            <Text style={styles.stepPillNum}>{currentStepIdx + 1}</Text>
            <Text style={styles.stepPillTotal}> / {STATUS_STEPS.length}</Text>
          </View>
          <Text style={styles.stepPillLabel}>{STATUS_STEPS[currentStepIdx]?.sub || ""}</Text>
        </View>
      </SafeAreaView>

      <ScrollView contentContainerStyle={{ paddingTop: 20, paddingBottom: 140 }} showsVerticalScrollIndicator={false}>
        {/* Progress timeline (9 steps) */}
        <View style={styles.outerWrap}>
          <View style={styles.timelineCard}>
            <View style={styles.cardTitleRow}>
              <Text style={styles.cardTitle}>STATUS TIMELINE</Text>
              <Text style={styles.cardCount}>{currentStepIdx + 1} / {STATUS_STEPS.length}</Text>
            </View>
            <View style={{ marginTop: 14 }}>
              {STATUS_STEPS.map((step, i) => {
                const done = i < currentStepIdx;
                const active = i === currentStepIdx && !isCompleted;
                const finishedAll = i <= currentStepIdx && isCompleted;
                const visited = done || active || finishedAll;
                const isLast = i === STATUS_STEPS.length - 1;
                const tone = visited ? colors.primary : colors.textMuted;
                return (
                  <View key={step.key} style={styles.stepRow} testID={`tracking-step-${step.key}`}>
                    <View style={[styles.stepDot, visited && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
                      {done || finishedAll ? (
                        <Ionicons name="checkmark" size={12} color={colors.onPrimary} />
                      ) : active ? (
                        <View style={styles.stepDotActive} />
                      ) : (
                        <Ionicons name={step.icon} size={11} color={colors.textMuted} />
                      )}
                    </View>
                    {active ? <PulseDot /> : null}
                    {!isLast && <View style={[styles.stepLine, visited && { backgroundColor: colors.primary }]} />}
                    <View style={{ marginLeft: 14, flex: 1, paddingBottom: !isLast ? 18 : 0 }}>
                      <Text style={[styles.stepLabel, { color: tone, fontWeight: active ? "800" : visited ? "700" : "600" }]}>
                        {step.label}
                      </Text>
                      <Text style={[styles.stepSubLine, { color: visited ? colors.textDim : colors.textMuted }]} numberOfLines={1}>
                        {step.sub}
                      </Text>
                      {active && <Text style={styles.liveTag}>● LIVE</Text>}
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        </View>

        {/* Technician location card */}
        {(currentStep === "tech_assigned" || currentStep === "en_route" || currentStep === "arrived" || currentStep === "in_progress") && (
          <View style={styles.outerWrap}>
            <View style={styles.locCard}>
              <View style={styles.locHeader}>
                <View style={styles.locIcon}>
                  <Ionicons name="locate" size={16} color={colors.onPrimary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.locTitle}>Technician Location</Text>
                  <Text style={styles.locSub}>{currentStep === "arrived" ? "On-site" : currentStep === "in_progress" ? "Working on your vehicle" : "Live position"}</Text>
                </View>
                <View style={styles.liveBadge}>
                  <View style={styles.liveDot} />
                  <Text style={styles.liveText}>LIVE</Text>
                </View>
              </View>
              <View style={styles.locMeta}>
                <View style={styles.locMetaCell}>
                  <Text style={styles.locMetaLabel}>DISTANCE</Text>
                  <Text style={styles.locMetaValue}>
                    {techDistanceKm != null ? `${Number(techDistanceKm).toFixed(1)} km` : currentStep === "arrived" ? "0 km" : "—"}
                  </Text>
                </View>
                <View style={styles.locMetaDivider} />
                <View style={styles.locMetaCell}>
                  <Text style={styles.locMetaLabel}>ETA</Text>
                  <Text style={styles.locMetaValue}>
                    {currentStep === "arrived" ? "Now" : currentStep === "in_progress" ? "Onsite" : eta ? `${eta} min` : "—"}
                  </Text>
                </View>
                <View style={styles.locMetaDivider} />
                <View style={styles.locMetaCell}>
                  <Text style={styles.locMetaLabel}>STATUS</Text>
                  <Text style={styles.locMetaValue}>{STATUS_STEPS[currentStepIdx]?.label || "—"}</Text>
                </View>
              </View>
            </View>
          </View>
        )}

        {/* Provider card */}
        {bkg.provider_id && (
          <View style={styles.outerWrap}>
            <View style={styles.providerCard}>
              <View style={styles.avatar}>
                <Text style={styles.avatarLetter}>{techName.charAt(0).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.providerName}>{techName}</Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 3 }}>
                  <Ionicons name="star" size={12} color="#F2B233" />
                  <Text style={styles.providerSub}>4.9 · Verified Pro</Text>
                </View>
              </View>
              <TouchableOpacity testID="message-pro" style={styles.smallIconBtn} hitSlop={10}>
                <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.primary} />
              </TouchableOpacity>
              <TouchableOpacity testID="call-pro-row" style={styles.smallIconBtn} hitSlop={10} onPress={() => Linking.openURL("tel:5550101")}>
                <Ionicons name="call-outline" size={18} color={colors.primary} />
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Trip details */}
        <Text style={styles.sectionTitle}>TRIP DETAILS</Text>
        <View style={styles.list}>
          <View style={[styles.row, styles.rowDivider]}>
            <View style={styles.rowIcon}><Ionicons name="receipt-outline" size={18} color={colors.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Booking</Text>
              <Text style={styles.rowSub}>#{String(bkg.booking_id || "").slice(-6).toUpperCase() || "—"}</Text>
            </View>
          </View>
          <View style={[styles.row, styles.rowDivider]}>
            <View style={styles.rowIcon}><Ionicons name="construct-outline" size={18} color={colors.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{bkg.service_name || "Service"}</Text>
              <Text style={styles.rowSub}>Service requested</Text>
            </View>
          </View>
          <View style={[styles.row, styles.rowDivider]}>
            <View style={styles.rowIcon}><Ionicons name="location-outline" size={18} color={colors.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{bkg.location?.address || "Pickup location"}</Text>
              <Text style={styles.rowSub}>GPS pickup</Text>
            </View>
          </View>
          <View style={styles.row}>
            <View style={styles.rowIcon}><Ionicons name="cash-outline" size={18} color={isPaid ? colors.success : colors.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{formatPrice(bkg.price)}</Text>
              <Text style={[styles.rowSub, isPaid && { color: colors.success, fontWeight: "700" }]}>
                {isPaid ? "✓ Paid" : "Awaiting payment"}
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Sticky action bar */}
      <SafeAreaView edges={["bottom"]} style={styles.stickyBar}>
        <View style={styles.stickyInner}>
          {!isCompleted && !isPaid && (
            <TouchableOpacity
              testID="cancel-booking"
              onPress={cancel}
              style={styles.cancelBtn}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Cancel this rescue request"
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            testID="pay-now"
            onPress={isPaid ? () => router.replace("/(customer)/home") : pay}
            activeOpacity={0.85}
            style={[styles.payBtn, { flex: isCompleted || isPaid ? 1 : 1.6 }]}
            accessibilityRole="button"
            accessibilityLabel={isPaid ? "Return to home" : `Pay ${formatPrice(bkg.price)} for this booking`}
          >
            <Text style={styles.payText}>{isPaid ? "Back to home" : `Pay ${formatPrice(bkg.price)}`}</Text>
            <Ionicons name="arrow-forward" size={18} color={colors.onPrimary} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  hero: { backgroundColor: colors.primary, paddingHorizontal: 16, paddingBottom: 22 },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 4 },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" },
  callBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" },
  heroTitle: { color: "#fff", fontSize: 16, fontWeight: "700" },
  heroStatus: { color: "rgba(255,255,255,0.85)", fontSize: 14, fontWeight: "600", marginTop: 28, textAlign: "center" },
  heroEtaRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "center", marginTop: 4, gap: 8 },
  heroEtaValue: { color: "#fff", fontSize: 64, fontWeight: "900", letterSpacing: -3 },
  heroEtaUnit: { color: "rgba(255,255,255,0.78)", fontSize: 16, fontWeight: "600" },

  stepPillRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14, paddingHorizontal: 4 },
  stepPill: { flexDirection: "row", alignItems: "baseline", paddingHorizontal: 12, paddingVertical: 5, borderRadius: 100, backgroundColor: "rgba(255,255,255,0.16)" },
  stepPillNum: { color: "#fff", fontSize: 13, fontWeight: "900", letterSpacing: 0.5 },
  stepPillTotal: { color: "rgba(255,255,255,0.7)", fontSize: 11, fontWeight: "700" },
  stepPillLabel: { flex: 1, color: "rgba(255,255,255,0.85)", fontSize: 11.5, fontWeight: "600" },

  outerWrap: { paddingHorizontal: 20, marginTop: 16 },
  timelineCard: { backgroundColor: colors.surface, borderRadius: 16, padding: 18, borderWidth: 1, borderColor: colors.border },
  cardTitleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cardTitle: { color: colors.textDim, fontSize: 10.5, fontWeight: "900", letterSpacing: 1.5 },
  cardCount: { color: colors.primary, fontSize: 11, fontWeight: "900" },

  stepRow: { flexDirection: "row", position: "relative" },
  stepDot: {
    width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.border,
    backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", zIndex: 2,
  },
  stepDotActive: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.onPrimary },
  stepLine: { position: "absolute", left: 10, top: 22, bottom: -4, width: 2, backgroundColor: colors.border, zIndex: 0 },
  stepLabel: { fontSize: 14 },
  stepSubLine: { fontSize: 11.5, marginTop: 2 },
  liveTag: { color: colors.primary, fontSize: 10, marginTop: 3, fontWeight: "900", letterSpacing: 1.3 },

  pulseWrap: {
    position: "absolute", left: -3, top: -3, width: 28, height: 28,
    alignItems: "center", justifyContent: "center", zIndex: 1,
  },
  pulseRing: { position: "absolute", width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primary },
  pulseCore: { width: 0, height: 0 },

  /* Tech location card */
  locCard: { backgroundColor: colors.primary, borderRadius: 16, padding: 16, gap: 14, overflow: "hidden" },
  locHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  locIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.16)", alignItems: "center", justifyContent: "center" },
  locTitle: { color: "#fff", fontSize: 14, fontWeight: "900" },
  locSub: { color: "rgba(255,255,255,0.78)", fontSize: 11.5, marginTop: 2 },
  liveBadge: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 100, backgroundColor: "rgba(16,185,129,0.18)" },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#10B981" },
  liveText: { color: "#10B981", fontSize: 10, fontWeight: "900", letterSpacing: 1.3 },
  locMeta: { flexDirection: "row", backgroundColor: "rgba(255,255,255,0.10)", borderRadius: 12, padding: 12 },
  locMetaCell: { flex: 1, alignItems: "center", gap: 4 },
  locMetaLabel: { color: "rgba(255,255,255,0.6)", fontSize: 9.5, fontWeight: "900", letterSpacing: 1.4 },
  locMetaValue: { color: "#fff", fontSize: 13, fontWeight: "900" },
  locMetaDivider: { width: 1, backgroundColor: "rgba(255,255,255,0.16)" },

  /* Provider card */
  providerCard: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.border, gap: 10 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  avatarLetter: { color: colors.onPrimary, fontSize: 18, fontWeight: "800" },
  providerName: { color: colors.text, fontSize: 15, fontWeight: "700" },
  providerSub: { color: colors.textDim, fontSize: 12, fontWeight: "500" },
  smallIconBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },

  sectionTitle: { color: colors.textDim, fontSize: 11, fontWeight: "800", letterSpacing: 1.5, marginTop: 22, marginBottom: 8, marginHorizontal: 24 },
  list: { marginHorizontal: 20, backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.borderSoft, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 14, gap: 12 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  rowIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  rowTitle: { color: colors.text, fontSize: 14, fontWeight: "700" },
  rowSub: { color: colors.textDim, fontSize: 12, marginTop: 2 },

  stickyBar: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  stickyInner: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingTop: 12, paddingBottom: 4, gap: 10 },
  cancelBtn: { flex: 1, paddingVertical: 14, borderRadius: 100, borderWidth: 1, borderColor: colors.emergency, alignItems: "center", justifyContent: "center" },
  cancelText: { color: colors.emergency, fontWeight: "800", fontSize: 14 },
  payBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: colors.primary, paddingVertical: 14, borderRadius: 100 },
  payText: { color: colors.onPrimary, fontWeight: "800", fontSize: 15 },
});

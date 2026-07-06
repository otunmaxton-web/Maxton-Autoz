import { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, TouchableOpacity, Linking, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/src/api";
import { Pro } from "@/src/services/website";

/**
 * Customer-side "Track your mechanic" screen.
 *
 * Route: /(customer)/tracking/[id]  where [id] is the booking numeric id or
 * public booking_id string. Polls GET /api/bookings/:id/track every 10s.
 *
 * Shows:
 *   - Booking status pill + job status timeline
 *   - Assigned mechanic card (initial avatar, name, rating, phone)
 *   - ETA + distance to arrival (haversine, ~30 km/h)
 *   - Call + Rate actions
 */

const STATUS_STEPS = [
  { key: "accepted", label: "Accepted" },
  { key: "en_route", label: "En route" },
  { key: "arrived", label: "Arrived" },
  { key: "started", label: "Work started" },
  { key: "completed", label: "Completed" },
];

export default function CustomerTracking() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const bookingId = String(params.id || "");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rating, setRating] = useState<number>(0);
  const [rateSubmitting, setRateSubmitting] = useState(false);
  const [rated, setRated] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await Pro.trackBooking(bookingId);
      setData(d);
      setError(null);
    } catch (e: any) {
      setError(e?.response?.data?.error || e?.message || "Unable to fetch tracking");
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => { load(); }, [load]);

  // Poll every 10s while the job is active
  useEffect(() => {
    const activeStatuses = ["confirmed", "in_progress", "pending"];
    if (!data?.booking || !activeStatuses.includes(data.booking.status)) return;
    const id = setInterval(load, 10000);
    return () => clearInterval(id);
  }, [data, load]);

  const onRate = async (stars: number) => {
    setRating(stars);
    setRateSubmitting(true);
    try {
      await Pro.rateBooking(bookingId, stars);
      setRated(true);
      Alert.alert("Thanks!", `You rated your mechanic ${stars} stars.`);
    } catch (e: any) {
      Alert.alert("Error", e?.response?.data?.error || "Could not submit rating");
    } finally {
      setRateSubmitting(false);
    }
  };

  if (loading) {
    return <SafeAreaView style={s.c}><View style={s.center}><ActivityIndicator color={colors.primary} /></View></SafeAreaView>;
  }

  if (error) {
    return (
      <SafeAreaView style={s.c}>
        <View style={s.center}>
          <Ionicons name="warning-outline" size={40} color={colors.emergency} />
          <Text style={s.errText}>{error}</Text>
          <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
            <Text style={s.backBtnText}>Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const booking = data.booking;
  const job = data.job;
  const pro = data.pro;
  const eta = data.eta_minutes;
  const dist = data.distance_km;
  const jobStatus = job?.status || "pending";
  const completed = booking?.status === "completed";
  const currentStepIdx = STATUS_STEPS.findIndex(s => s.key === jobStatus);

  return (
    <SafeAreaView style={s.c} testID="customer-tracking">
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.iconBtn}>
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={s.h1}>Track your mechanic</Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        {/* Big ETA hero */}
        {pro && !completed && (
          <View style={s.etaCard}>
            <Text style={s.etaLabel}>{jobStatus === "arrived" || jobStatus === "started" ? "MECHANIC ON SITE" : "ARRIVING IN"}</Text>
            <Text style={s.etaValue}>{jobStatus === "arrived" || jobStatus === "started" ? "🔧" : eta != null ? `${eta} min` : "—"}</Text>
            {dist != null && jobStatus !== "arrived" && jobStatus !== "started" && (
              <Text style={s.etaSub}>{dist.toFixed(1)} km away</Text>
            )}
          </View>
        )}

        {/* Booking summary */}
        <View style={s.card}>
          <View style={s.rowBetween}>
            <Text style={s.bookingId}>#{booking.booking_id || booking.id}</Text>
            <View style={[s.pill, statusPill(booking.status).bg]}>
              <Text style={[s.pillText, statusPill(booking.status).fg]}>{booking.status.replace("_", " ").toUpperCase()}</Text>
            </View>
          </View>
          <Text style={s.service}>{booking.service}</Text>
          {booking.address && (
            <View style={s.locRow}>
              <Ionicons name="location-outline" size={14} color={colors.textDim} />
              <Text style={s.locText}>{booking.address}</Text>
            </View>
          )}
        </View>

        {/* Assigned mechanic */}
        {pro ? (
          <View style={s.card}>
            <Text style={s.section}>YOUR MECHANIC</Text>
            <View style={s.proRow}>
              <View style={s.avatar}>
                <Text style={s.avatarText}>{(pro.name || "M").charAt(0).toUpperCase()}</Text>
                {pro.online && <View style={s.onlineDot} />}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.proName}>{pro.name || "Your Maxton Pro"}</Text>
                <View style={s.proMeta}>
                  <Ionicons name="star" size={12} color={colors.warning} />
                  <Text style={s.proMetaText}>{Number(pro.rating || 0).toFixed(1)} rating</Text>
                  {pro.last_seen_at && <Text style={s.proMetaText}> · Last seen {timeAgo(pro.last_seen_at)}</Text>}
                </View>
              </View>
              {pro.phone && (
                <TouchableOpacity onPress={() => Linking.openURL(`tel:${pro.phone}`)} style={s.callBtn}>
                  <Ionicons name="call" size={18} color="#fff" />
                </TouchableOpacity>
              )}
            </View>
          </View>
        ) : (
          <View style={s.card}>
            <View style={{ alignItems: "center", padding: 20 }}>
              <ActivityIndicator color={colors.primary} />
              <Text style={s.searchingText}>Looking for a mechanic near you…</Text>
              <Text style={s.searchingSub}>We'll notify you as soon as one accepts your request.</Text>
            </View>
          </View>
        )}

        {/* Status timeline */}
        {pro && (
          <View style={s.card}>
            <Text style={s.section}>PROGRESS</Text>
            {STATUS_STEPS.map((step, i) => {
              const done = i <= currentStepIdx;
              const active = i === currentStepIdx;
              return (
                <View key={step.key} style={s.timelineRow}>
                  <View style={[s.timelineDot, done && s.timelineDotDone, active && s.timelineDotActive]}>
                    {done ? <Ionicons name="checkmark" size={11} color="#fff" /> : null}
                  </View>
                  {i < STATUS_STEPS.length - 1 && <View style={[s.timelineLine, done && s.timelineLineDone]} />}
                  <Text style={[s.timelineLabel, active && { color: colors.text, fontWeight: "800" }]}>{step.label}</Text>
                </View>
              );
            })}
          </View>
        )}

        {/* Rate the pro after completion */}
        {completed && pro && (
          <View style={s.card}>
            <Text style={s.section}>RATE YOUR MECHANIC</Text>
            <View style={s.starsRow}>
              {[1, 2, 3, 4, 5].map(n => (
                <TouchableOpacity key={n} disabled={rateSubmitting || rated} onPress={() => onRate(n)} testID={`rate-${n}`} style={{ padding: 4 }}>
                  <Ionicons name={n <= (rated ? rating : rating || 0) ? "star" : "star-outline"} size={36} color={colors.warning} />
                </TouchableOpacity>
              ))}
            </View>
            {rated ? (
              <Text style={s.thanks}>Thank you for your feedback! 🎉</Text>
            ) : (
              <Text style={s.rateHint}>Tap a star to rate. Optional — helps other customers.</Text>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function timeAgo(iso: string): string {
  const diffS = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (diffS < 60) return "just now";
  if (diffS < 3600) return `${Math.round(diffS / 60)} min ago`;
  return `${Math.round(diffS / 3600)}h ago`;
}

function statusPill(status: string) {
  const map: Record<string, { bg: any; fg: any }> = {
    pending: { bg: { backgroundColor: "#fef3c7" }, fg: { color: "#92400e" } },
    confirmed: { bg: { backgroundColor: "#dbeafe" }, fg: { color: "#1e40af" } },
    in_progress: { bg: { backgroundColor: "#e0e7ff" }, fg: { color: "#3730a3" } },
    completed: { bg: { backgroundColor: "#d1fae5" }, fg: { color: "#065f46" } },
    cancelled: { bg: { backgroundColor: "#f3f4f6" }, fg: { color: "#4b5563" } },
  };
  return map[status] || map.pending;
}

const s = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 20 },
  header: { flexDirection: "row", alignItems: "center", padding: 12, borderBottomWidth: 1, borderColor: colors.borderSoft, backgroundColor: colors.surface },
  iconBtn: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  h1: { flex: 1, textAlign: "center", color: colors.text, fontSize: 16, fontWeight: "800" },
  errText: { color: colors.text, marginTop: 12, textAlign: "center" },
  backBtn: { marginTop: 20, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 100, backgroundColor: colors.primary },
  backBtnText: { color: colors.onPrimary, fontWeight: "800" },

  etaCard: { backgroundColor: colors.primary, borderRadius: 22, padding: 22, alignItems: "flex-start", marginBottom: 12 },
  etaLabel: { color: "rgba(255,255,255,0.85)", fontSize: 11, fontWeight: "800", letterSpacing: 1.2 },
  etaValue: { color: "#fff", fontSize: 44, fontWeight: "900", marginTop: 6 },
  etaSub: { color: "rgba(255,255,255,0.85)", fontSize: 13, marginTop: 4 },

  card: { backgroundColor: colors.surface, borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: colors.border },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  bookingId: { color: colors.textDim, fontFamily: "monospace", fontSize: 11 },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 100 },
  pillText: { fontSize: 9, fontWeight: "800", letterSpacing: 0.8 },
  service: { color: colors.text, fontSize: 18, fontWeight: "800", marginTop: 6 },
  locRow: { flexDirection: "row", alignItems: "flex-start", gap: 6, marginTop: 6 },
  locText: { color: colors.textDim, fontSize: 12, flex: 1 },

  section: { color: colors.textDim, fontSize: 10, fontWeight: "800", letterSpacing: 1.2, marginBottom: 12 },

  proRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  avatarText: { color: colors.primary, fontSize: 22, fontWeight: "900" },
  onlineDot: { position: "absolute", bottom: 2, right: 2, width: 12, height: 12, borderRadius: 6, backgroundColor: "#10b981", borderWidth: 2, borderColor: colors.surface },
  proName: { color: colors.text, fontSize: 16, fontWeight: "800" },
  proMeta: { flexDirection: "row", alignItems: "center", marginTop: 4, gap: 3 },
  proMetaText: { color: colors.textDim, fontSize: 12 },
  callBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.success, alignItems: "center", justifyContent: "center" },
  searchingText: { color: colors.text, fontSize: 15, fontWeight: "700", marginTop: 12 },
  searchingSub: { color: colors.textDim, fontSize: 12, marginTop: 6, textAlign: "center" },

  timelineRow: { flexDirection: "row", alignItems: "center", marginBottom: 12, position: "relative" },
  timelineDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.borderSoft, alignItems: "center", justifyContent: "center", zIndex: 2 },
  timelineDotDone: { backgroundColor: colors.success },
  timelineDotActive: { backgroundColor: colors.primary },
  timelineLine: { position: "absolute", left: 9, top: 20, width: 2, height: 24, backgroundColor: colors.borderSoft },
  timelineLineDone: { backgroundColor: colors.success },
  timelineLabel: { color: colors.textDim, fontSize: 14, marginLeft: 12 },

  starsRow: { flexDirection: "row", justifyContent: "center", gap: 4 },
  rateHint: { color: colors.textDim, fontSize: 12, textAlign: "center", marginTop: 8 },
  thanks: { color: colors.success, fontSize: 14, fontWeight: "700", textAlign: "center", marginTop: 8 },
});

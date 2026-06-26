import { useEffect, useState, useCallback } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, Linking, Platform, ScrollView } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";
import { Ionicons } from "@expo/vector-icons";
import { api, colors, formatPrice } from "@/src/api";
import { usePollingValue } from "@/src/utils/usePollingValue";

const STATUS_STEPS: { key: string; label: string; icon: keyof typeof import("@expo/vector-icons").Ionicons.glyphMap }[] = [
  { key: "searching", label: "Finding provider", icon: "search-outline" },
  { key: "assigned", label: "Provider assigned", icon: "person-outline" },
  { key: "arrived", label: "Driver arrived", icon: "location-outline" },
  { key: "in_progress", label: "Service in progress", icon: "construct-outline" },
  { key: "completed", label: "Completed", icon: "checkmark-circle" },
];

export default function Tracking() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const router = useRouter();
  const [eta, setEta] = useState(0);

  // Poll booking status every 5s. The hook pauses on app backgrounding and
  // resumes on return -- saves battery + bandwidth vs naive setInterval.
  const fetcher = useCallback(async () => {
    const res = await api.get(`/bookings/${bookingId}`);
    return res.data;
  }, [bookingId]);

  const { data: bkg } = usePollingValue<any>(fetcher, {
    intervalMs: 5_000,
    enabled: !!bookingId,
    onSuccess: (d: any) => {
      // Only seed the ETA on first fetch (when previous eta is 0); afterwards
      // the local minute-by-minute countdown takes over so the UI isn't jumpy.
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
    } catch (e: any) { Alert.alert("Payment failed", e?.response?.data?.detail || "Try again"); }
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

  if (!bkg) return <View style={styles.c}><ActivityIndicator color={colors.primary} style={{ marginTop: 80 }} /></View>;

  const currentStepIdx = STATUS_STEPS.findIndex(s => s.key === bkg.status);
  const isCompleted = bkg.status === "completed";
  const isPaid = bkg.payment_status === "paid";

  return (
    <View style={styles.c} testID="tracking-screen">
      {/* Navy hero with status */}
      <SafeAreaView edges={["top"]} style={styles.hero}>
        <View style={styles.heroTop}>
          <TouchableOpacity onPress={() => router.replace("/(customer)/home")} hitSlop={10} style={styles.backBtn} testID="tracking-back">
            <Ionicons name="chevron-back" size={22} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.heroTitle}>Live tracking</Text>
          <TouchableOpacity hitSlop={10} style={styles.callBtn} onPress={() => Linking.openURL("tel:5550101")} testID="call-pro">
            <Ionicons name="call" size={18} color="#fff" />
          </TouchableOpacity>
        </View>

        <Text style={styles.heroStatus}>
          {isCompleted ? "Service complete" : bkg.status === "arrived" ? "Driver has arrived" : bkg.status === "in_progress" ? "Service in progress" : bkg.provider_id ? "On the way" : "Finding nearest pro"}
        </Text>
        <View style={styles.heroEtaRow}>
          {!isCompleted ? (
            <>
              <Text style={styles.heroEtaValue}>{eta}</Text>
              <Text style={styles.heroEtaUnit}>min away</Text>
            </>
          ) : (
            <Text style={styles.heroEtaValue}>✓</Text>
          )}
        </View>
      </SafeAreaView>

      <ScrollView contentContainerStyle={{ paddingTop: 20, paddingBottom: 140 }} showsVerticalScrollIndicator={false}>
        {/* Progress timeline */}
        <View style={styles.outerWrap}>
          <View style={styles.timelineCard}>
            <Text style={styles.cardTitle}>Status</Text>
            <View style={{ marginTop: 12 }}>
              {STATUS_STEPS.map((step, i) => {
                const done = i < currentStepIdx;
                const active = i === currentStepIdx;
                const tone = done || active ? colors.primary : colors.textMuted;
                return (
                  <View key={step.key} style={styles.stepRow}>
                    <View style={[styles.stepDot, (done || active) && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
                      {done ? <Ionicons name="checkmark" size={14} color={colors.onPrimary} /> : active ? <View style={styles.stepDotActive} /> : null}
                    </View>
                    {i !== STATUS_STEPS.length - 1 && <View style={[styles.stepLine, done && { backgroundColor: colors.primary }]} />}
                    <View style={{ marginLeft: 14, flex: 1, paddingBottom: i !== STATUS_STEPS.length - 1 ? 18 : 0 }}>
                      <Text style={[styles.stepLabel, { color: tone, fontWeight: active ? "800" : "600" }]}>{step.label}</Text>
                      {active && !isCompleted && <Text style={styles.stepSub}>Live</Text>}
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        </View>

        {/* Provider card */}
        {bkg.provider_id && (
          <View style={styles.outerWrap}>
            <View style={styles.providerCard}>
              <View style={styles.avatar}><Text style={styles.avatarLetter}>{(bkg.provider_name || "M").charAt(0).toUpperCase()}</Text></View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.providerName}>{bkg.provider_name || "Assigning..."}</Text>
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
        <Text style={styles.sectionTitle}>Trip details</Text>
        <View style={styles.list}>
          <View style={[styles.row, styles.rowDivider]}>
            <View style={styles.rowIcon}><Ionicons name="receipt-outline" size={18} color={colors.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Booking</Text>
              <Text style={styles.rowSub}>#{bkg.booking_id?.slice(-6).toUpperCase()}</Text>
            </View>
          </View>
          <View style={[styles.row, styles.rowDivider]}>
            <View style={styles.rowIcon}><Ionicons name="construct-outline" size={18} color={colors.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{bkg.service_name}</Text>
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
              <Text style={[styles.rowSub, isPaid && { color: colors.success, fontWeight: "700" }]}>{isPaid ? "✓ Paid" : "Awaiting payment"}</Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Sticky action bar */}
      <SafeAreaView edges={["bottom"]} style={styles.stickyBar}>
        <View style={styles.stickyInner}>
          {!isCompleted && !isPaid && (
            <TouchableOpacity testID="cancel-booking" onPress={cancel} style={styles.cancelBtn} activeOpacity={0.7}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            testID="pay-now"
            onPress={isPaid ? () => router.replace("/(customer)/home") : pay}
            activeOpacity={0.85}
            style={[styles.payBtn, { flex: isCompleted || isPaid ? 1 : 1.6 }]}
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
  hero: { backgroundColor: colors.primary, paddingHorizontal: 16, paddingBottom: 28 },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 4 },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" },
  callBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" },
  heroTitle: { color: "#fff", fontSize: 16, fontWeight: "700" },
  heroStatus: { color: "rgba(255,255,255,0.85)", fontSize: 14, fontWeight: "600", marginTop: 28, textAlign: "center" },
  heroEtaRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "center", marginTop: 4, gap: 8 },
  heroEtaValue: { color: "#fff", fontSize: 64, fontWeight: "900", letterSpacing: -3 },
  heroEtaUnit: { color: "rgba(255,255,255,0.78)", fontSize: 16, fontWeight: "600" },

  outerWrap: { paddingHorizontal: 20, marginTop: 16 },
  timelineCard: { backgroundColor: colors.surface, borderRadius: 16, padding: 18, borderWidth: 1, borderColor: colors.border },
  cardTitle: { color: colors.textDim, fontSize: 11, fontWeight: "800", letterSpacing: 1.5 },

  stepRow: { flexDirection: "row", position: "relative" },
  stepDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", zIndex: 1 },
  stepDotActive: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.onPrimary },
  stepLine: { position: "absolute", left: 10, top: 22, bottom: -4, width: 2, backgroundColor: colors.border, zIndex: 0 },
  stepLabel: { fontSize: 14 },
  stepSub: { color: colors.primary, fontSize: 11, marginTop: 2, fontWeight: "700" },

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

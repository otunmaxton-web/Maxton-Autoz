import { useEffect, useState, useCallback } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, ActivityIndicator, Switch, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/src/api";
import { Pro, kobo, type ProSummary } from "@/src/services/website";

/**
 * Pro Home. Uber-Driver-inspired dashboard.
 *   - Big online/offline switch (only enabled once KYC approved)
 *   - Today's earnings, jobs completed, rating
 *   - Shortcuts to Jobs / Earnings / Wallet
 */
export default function ProHome() {
  const router = useRouter();
  const [me, setMe] = useState<ProSummary | null>(null);
  const [todayKobo, setTodayKobo] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingOnline, setTogglingOnline] = useState(false);

  const load = useCallback(async () => {
    try {
      const [m, e] = await Promise.all([Pro.me(), Pro.earnings("today")]);
      setMe(m);
      setTodayKobo(e.total_kobo);
    } catch (err: any) {
      // silently degrade; likely no pro row yet
      // eslint-disable-next-line no-console
      console.warn("[ProHome] load", err?.message || err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  useEffect(() => {
    if (!me || !me.pro.online) return;
    // While online, ping availability every 30s to refresh last_seen_at. This
    // also functions as a lightweight heartbeat for the admin "online now" view.
    const id = setInterval(() => {
      Pro.setAvailability(true).catch(() => {});
    }, 30000);
    return () => clearInterval(id);
  }, [me]);

  const onToggleOnline = async (next: boolean) => {
    if (!me) return;
    if (me.pro.status !== "approved") {
      Alert.alert("Approval required", "Your account is still under review. You'll be able to go online once an admin approves your documents.");
      return;
    }
    setTogglingOnline(true);
    try {
      await Pro.setAvailability(next);
      await load();
    } catch (e: any) {
      Alert.alert("Error", e?.response?.data?.error || "Could not update status");
    } finally {
      setTogglingOnline(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={s.c}><View style={s.center}><ActivityIndicator size="large" color={colors.warning} /></View></SafeAreaView>
    );
  }

  const status = me?.pro.status || "pending";
  const online = !!me?.pro.online;
  const canGoOnline = status === "approved";

  return (
    <SafeAreaView style={s.c} testID="pro-home">
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.warning} />}>
        {/* ─── PRO PORTAL banner: makes it unambiguous this is the pro app,
              and offers an escape hatch back to the customer app. ─── */}
        <View style={s.proBadge}>
          <View style={s.proBadgeInner}>
            <Ionicons name="briefcase" size={12} color={colors.warning} />
            <Text style={s.proBadgeText}>MAXTON PRO PORTAL</Text>
          </View>
          <TouchableOpacity onPress={() => router.replace("/(customer)/home")} testID="pro-back-to-customer">
            <Text style={s.backLink}>← Customer view</Text>
          </TouchableOpacity>
        </View>

        <Text style={s.hi}>Hey {me?.pro.name?.split(" ")[0] || "Pro"} 👋</Text>
        <Text style={s.sub}>Ready to earn today?</Text>

        {/* ─── Online/offline hero card ─── */}
        <View style={[s.hero, online && s.heroOnline]}>
          <View style={{ flex: 1 }}>
            <Text style={[s.heroLabel, online && { color: "#fff" }]}>{online ? "YOU'RE ONLINE" : "YOU'RE OFFLINE"}</Text>
            <Text style={[s.heroSub, online && { color: "rgba(255,255,255,0.85)" }]}>{online ? "Receiving job alerts" : canGoOnline ? "Tap the switch to start receiving jobs" : "KYC review pending"}</Text>
          </View>
          <Switch
            testID="pro-online-switch"
            value={online}
            disabled={!canGoOnline || togglingOnline}
            onValueChange={onToggleOnline}
            trackColor={{ true: "#10b981", false: colors.borderSoft }}
            thumbColor="#fff"
            ios_backgroundColor={colors.borderSoft}
          />
        </View>

        {/* ─── KYC banner ─── */}
        {status !== "approved" && (
          <TouchableOpacity testID="pro-kyc-cta" style={s.kycBanner} onPress={() => router.push("/(provider)/verification" as any)}>
            <Ionicons name={status === "suspended" ? "warning" : "document-text"} size={22} color="#fff" />
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={s.kycTitle}>
                {status === "pending" ? "Complete your verification" : status === "suspended" ? "Account suspended" : "KYC needs attention"}
              </Text>
              <Text style={s.kycSub}>
                {status === "pending" ? "Upload your documents to start receiving jobs." : status === "suspended" ? "Contact support." : "Review admin feedback and resubmit."}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#fff" />
          </TouchableOpacity>
        )}

        {/* ─── KPI cards ─── */}
        <View style={s.kpiGrid}>
          <View style={s.kpi}>
            <Text style={s.kpiLabel}>TODAY</Text>
            <Text style={s.kpiValue}>{kobo(todayKobo)}</Text>
          </View>
          <View style={s.kpi}>
            <Text style={s.kpiLabel}>COMPLETED</Text>
            <Text style={s.kpiValue}>{me?.stats.jobs_completed || 0}</Text>
          </View>
          <View style={s.kpi}>
            <Text style={s.kpiLabel}>RATING</Text>
            <Text style={s.kpiValue}>{(me?.stats.avg_rating || 0).toFixed(1)}★</Text>
          </View>
          <View style={s.kpi}>
            <Text style={s.kpiLabel}>ACCEPT %</Text>
            <Text style={s.kpiValue}>{Math.round((me?.stats.acceptance_rate || 0) * 100)}%</Text>
          </View>
        </View>

        {/* ─── Quick actions ─── */}
        <Text style={s.sectionH}>QUICK ACTIONS</Text>
        <TouchableOpacity style={s.action} onPress={() => router.push("/(provider)/jobs" as any)}>
          <Ionicons name="list-outline" size={18} color={colors.warning} />
          <Text style={s.actionText}>View job feed</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textDim} />
        </TouchableOpacity>
        <TouchableOpacity style={s.action} onPress={() => router.push("/(provider)/earnings" as any)}>
          <Ionicons name="trending-up-outline" size={18} color={colors.warning} />
          <Text style={s.actionText}>Earnings dashboard</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textDim} />
        </TouchableOpacity>
        <TouchableOpacity style={s.action} onPress={() => router.push("/(provider)/wallet" as any)}>
          <Ionicons name="wallet-outline" size={18} color={colors.warning} />
          <Text style={s.actionText}>Wallet & cashout</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textDim} />
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  proBadge: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
  proBadgeInner: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(245,158,11,0.12)", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 100, borderWidth: 1, borderColor: "rgba(245,158,11,0.35)" },
  proBadgeText: { color: colors.warning, fontSize: 10, fontWeight: "900", letterSpacing: 1.4 },
  backLink: { color: colors.textDim, fontSize: 12, fontWeight: "700" },
  hi: { color: colors.text, fontSize: 26, fontWeight: "800" },
  sub: { color: colors.textDim, fontSize: 14, marginTop: 4, marginBottom: 18 },
  hero: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, borderRadius: 18, padding: 18, borderWidth: 1, borderColor: colors.border },
  heroOnline: { backgroundColor: "#059669", borderColor: "#047857" },
  heroLabel: { color: colors.text, fontSize: 15, fontWeight: "900", letterSpacing: 1.1 },
  heroSub: { color: colors.textDim, fontSize: 12, marginTop: 4 },
  kycBanner: { flexDirection: "row", alignItems: "center", backgroundColor: colors.warning, borderRadius: 14, padding: 14, marginTop: 12 },
  kycTitle: { color: "#fff", fontWeight: "800", fontSize: 14 },
  kycSub: { color: "rgba(255,255,255,0.85)", fontSize: 12, marginTop: 2 },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 20 },
  kpi: { flexGrow: 1, flexBasis: "46%", backgroundColor: colors.surface, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: colors.border },
  kpiLabel: { color: colors.textDim, fontSize: 10, fontWeight: "700", letterSpacing: 1 },
  kpiValue: { color: colors.text, fontSize: 22, fontWeight: "900", marginTop: 4 },
  sectionH: { color: colors.textDim, fontSize: 10, fontWeight: "800", letterSpacing: 1.2, marginTop: 22, marginBottom: 8 },
  action: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, padding: 14, borderRadius: 12, marginBottom: 8, borderWidth: 1, borderColor: colors.border },
  actionText: { flex: 1, color: colors.text, fontWeight: "700", fontSize: 14 },
});

import { useCallback, useState } from "react";
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, TouchableOpacity, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { colors } from "@/src/api";
import { Pro, kobo } from "@/src/services/website";

export default function ProEarnings() {
  const [period, setPeriod] = useState<"today" | "week" | "month">("week");
  const [total, setTotal] = useState(0);
  const [daily, setDaily] = useState<Record<string, number>>({});
  const [txns, setTxns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await Pro.earnings(period);
      setTotal(r.total_kobo); setDaily(r.daily); setTxns(r.txns);
    } catch (e) { /* silent */ }
    finally { setLoading(false); setRefreshing(false); }
  }, [period]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading) return <SafeAreaView style={s.c}><View style={s.center}><ActivityIndicator color={colors.warning} /></View></SafeAreaView>;

  const dailyEntries = Object.entries(daily);
  const maxDaily = Math.max(1, ...dailyEntries.map(([, v]) => v));

  return (
    <SafeAreaView style={s.c} testID="pro-earnings">
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.warning} />}>
        <Text style={s.h1}>Earnings</Text>
        <View style={s.periodRow}>
          {(["today", "week", "month"] as const).map(p => (
            <TouchableOpacity key={p} testID={`pro-earn-${p}`} onPress={() => setPeriod(p)} style={[s.periodBtn, period === p && s.periodBtnActive]}>
              <Text style={[s.periodText, period === p && { color: "#fff" }]}>{p.toUpperCase()}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={s.totalCard}>
          <Text style={s.totalLabel}>{period === "today" ? "TODAY'S EARNINGS" : period === "week" ? "THIS WEEK" : "THIS MONTH"}</Text>
          <Text style={s.totalValue}>{kobo(total)}</Text>
        </View>

        <Text style={s.section}>DAILY BREAKDOWN (LAST 7 DAYS)</Text>
        <View style={s.chart}>
          {dailyEntries.map(([date, amt]) => {
            const heightPct = Math.max(4, (amt / maxDaily) * 100);
            const label = new Date(date).toLocaleDateString("en-NG", { weekday: "short" });
            return (
              <View key={date} style={s.chartCol}>
                <View style={s.chartBarWrap}>
                  <View style={[s.chartBar, { height: `${heightPct}%` }]} />
                </View>
                <Text style={s.chartLabel}>{label}</Text>
                <Text style={s.chartValue}>{kobo(amt).replace("₦", "₦")}</Text>
              </View>
            );
          })}
        </View>

        <Text style={s.section}>RECENT PAYOUTS</Text>
        {txns.length === 0 ? (
          <Text style={s.emptyText}>No payouts yet.</Text>
        ) : txns.map((t) => (
          <View key={t.id} style={s.txn}>
            <View style={{ flex: 1 }}>
              <Text style={s.txnDesc}>{t.description || `${t.type} · Job #${t.job_id ?? ""}`}</Text>
              <Text style={s.txnDate}>{new Date(t.created_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</Text>
            </View>
            <Text style={s.txnAmount}>{kobo(t.amount_kobo)}</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  h1: { color: colors.text, fontSize: 24, fontWeight: "800", marginBottom: 12 },
  periodRow: { flexDirection: "row", gap: 8, marginBottom: 16 },
  periodBtn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 100, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  periodBtnActive: { backgroundColor: colors.warning, borderColor: colors.warning },
  periodText: { color: colors.textDim, fontWeight: "800", fontSize: 10, letterSpacing: 1 },
  totalCard: { backgroundColor: colors.warning, borderRadius: 18, padding: 22 },
  totalLabel: { color: "rgba(255,255,255,0.85)", fontSize: 11, fontWeight: "800", letterSpacing: 1.2 },
  totalValue: { color: "#fff", fontSize: 40, fontWeight: "900", marginTop: 4 },
  section: { color: colors.textDim, fontSize: 10, fontWeight: "800", letterSpacing: 1.2, marginTop: 24, marginBottom: 10 },
  chart: { flexDirection: "row", justifyContent: "space-between", height: 160, alignItems: "flex-end", backgroundColor: colors.surface, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: colors.border },
  chartCol: { flex: 1, alignItems: "center" },
  chartBarWrap: { width: 20, height: 100, justifyContent: "flex-end" },
  chartBar: { width: "100%", backgroundColor: colors.warning, borderRadius: 4 },
  chartLabel: { color: colors.textDim, fontSize: 10, fontWeight: "700", marginTop: 6 },
  chartValue: { color: colors.text, fontSize: 9, fontWeight: "600", marginTop: 2 },
  emptyText: { color: colors.textDim, fontSize: 13, textAlign: "center", padding: 20 },
  txn: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, padding: 12, borderRadius: 10, marginBottom: 8, borderWidth: 1, borderColor: colors.borderSoft },
  txnDesc: { color: colors.text, fontWeight: "700", fontSize: 13 },
  txnDate: { color: colors.textDim, fontSize: 11, marginTop: 2 },
  txnAmount: { color: colors.success, fontWeight: "900", fontSize: 15 },
});

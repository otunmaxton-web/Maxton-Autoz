import { useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, TouchableOpacity } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, formatPrice } from "@/src/api";
import { Jobs, type JobsEarnings } from "@/src/services/website";

export default function Earnings() {
  const router = useRouter();
  const [data, setData] = useState<JobsEarnings | null>(null);
  useEffect(() => { (async () => { try { setData(await Jobs.earnings()); } catch {} })(); }, []);

  if (!data) return <View style={styles.c}><ActivityIndicator color={colors.primary} style={{ marginTop: 80 }} /></View>;

  const weekly = data.weekly || [];
  const maxDay = Math.max(1, ...weekly.map((d) => d.amount_kobo));
  const avgPerJob = data.jobs_completed ? data.total_kobo / data.jobs_completed : 0;
  const weekTotal = data.week_kobo;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID="earnings-screen">
      <SafeAreaView edges={["top"]} style={styles.hero}>
        <View style={styles.heroTop}>
          <TouchableOpacity onPress={() => router.back()} hitSlop={10} style={styles.backBtn} testID="earnings-back">
            <Ionicons name="chevron-back" size={22} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.heroTitle}>Earnings</Text>
          <View style={{ width: 36 }} />
        </View>
        <Text style={styles.heroLabel}>TOTAL EARNED</Text>
        <Text style={styles.heroBigNum}>{formatPrice(data.total_kobo || 0)}</Text>
        <Text style={styles.heroSub}>{data.jobs_completed || 0} jobs completed · all-time</Text>
      </SafeAreaView>

      <ScrollView contentContainerStyle={{ paddingTop: 20, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        {/* Quick stats */}
        <View style={styles.outerWrap}>
          <View style={styles.statRow}>
            <View style={styles.statTile}>
              <Text style={styles.statLabel}>TODAY</Text>
              <Text style={styles.statValue}>{formatPrice(data.today_cents || 0)}</Text>
            </View>
            <View style={styles.statTile}>
              <Text style={styles.statLabel}>THIS WEEK</Text>
              <Text style={styles.statValue}>{formatPrice(weekTotal)}</Text>
            </View>
            <View style={styles.statTile}>
              <Text style={styles.statLabel}>AVG / JOB</Text>
              <Text style={styles.statValue}>{formatPrice(avgPerJob)}</Text>
            </View>
          </View>
        </View>

        {/* Chart card */}
        <Text style={styles.sectionTitle}>Last 7 days</Text>
        <View style={styles.outerWrap}>
          <View style={styles.chartCard}>
            <View style={styles.chartHeader}>
              <Text style={styles.chartTitle}>{formatPrice(weekTotal)}</Text>
              <Text style={styles.chartSub}>weekly revenue</Text>
            </View>
            <View style={styles.chart}>
              {weekly.map((d, i) => {
                const amount = d.amount_kobo;
                const h = Math.max(6, (amount / maxDay) * 140);
                const isToday = i === weekly.length - 1;
                return (
                  <View key={`${d.date}-${i}`} style={styles.barCol}>
                    <View style={[styles.bar, { height: h, backgroundColor: isToday ? colors.success : colors.primary }]} />
                    <Text style={[styles.barDay, isToday && { color: colors.primary, fontWeight: "800" }]}>{d.day}</Text>
                    <Text style={styles.barAmt}>{formatPrice(amount, false)}</Text>
                  </View>
                );
              })}
            </View>
            <View style={styles.legend}>
              <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: colors.primary }]} /><Text style={styles.legendText}>Past day</Text></View>
              <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: colors.success }]} /><Text style={styles.legendText}>Today</Text></View>
            </View>
          </View>
        </View>

        {/* Payout card */}
        <Text style={styles.sectionTitle}>Payout</Text>
        <View style={styles.outerWrap}>
          <View style={styles.payoutCard}>
            <View style={styles.payoutIcon}><Ionicons name="wallet-outline" size={22} color={colors.onPrimary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.payoutTitle}>Instant payout</Text>
              <Text style={styles.payoutSub}>Cash out anytime to your Nigerian bank or wallet · settles in &lt; 30 min</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="rgba(255,255,255,0.85)" />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  hero: { backgroundColor: colors.primary, paddingHorizontal: 16, paddingBottom: 28 },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 4 },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" },
  heroTitle: { color: "#fff", fontSize: 16, fontWeight: "700" },
  heroLabel: { color: "rgba(255,255,255,0.78)", fontSize: 10, fontWeight: "800", letterSpacing: 1.2, marginTop: 22 },
  heroBigNum: { color: "#fff", fontSize: 44, fontWeight: "900", marginTop: 6, letterSpacing: -2 },
  heroSub: { color: "rgba(255,255,255,0.78)", fontSize: 13, marginTop: 4, fontWeight: "500" },

  outerWrap: { paddingHorizontal: 20 },
  statRow: { flexDirection: "row", gap: 10 },
  statTile: { flex: 1, backgroundColor: colors.surface, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.border },
  statLabel: { color: colors.textDim, fontSize: 9, fontWeight: "800", letterSpacing: 1.2 },
  statValue: { color: colors.text, fontSize: 16, fontWeight: "900", marginTop: 6, letterSpacing: -0.3 },

  sectionTitle: { color: colors.textDim, fontSize: 11, fontWeight: "800", letterSpacing: 1.5, marginTop: 22, marginBottom: 8, marginHorizontal: 24 },
  chartCard: { backgroundColor: colors.surface, padding: 18, borderRadius: 16, borderWidth: 1, borderColor: colors.border },
  chartHeader: { marginBottom: 16 },
  chartTitle: { color: colors.text, fontSize: 24, fontWeight: "900", letterSpacing: -0.5 },
  chartSub: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  chart: { flexDirection: "row", justifyContent: "space-between", height: 180, alignItems: "flex-end", paddingBottom: 4 },
  barCol: { alignItems: "center", flex: 1 },
  bar: { width: 18, borderRadius: 6 },
  barDay: { color: colors.textDim, fontSize: 11, marginTop: 8, fontWeight: "700" },
  barAmt: { color: colors.textMuted, fontSize: 9, fontWeight: "700", marginTop: 2 },
  legend: { flexDirection: "row", gap: 18, marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.borderSoft },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { color: colors.textDim, fontSize: 11, fontWeight: "600" },

  payoutCard: { flexDirection: "row", alignItems: "center", backgroundColor: colors.primary, padding: 16, borderRadius: 16, gap: 14 },
  payoutIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" },
  payoutTitle: { color: colors.onPrimary, fontSize: 15, fontWeight: "800" },
  payoutSub: { color: "rgba(255,255,255,0.78)", fontSize: 12, marginTop: 3, fontWeight: "500" },
});

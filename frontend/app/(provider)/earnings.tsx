import { useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, colors, formatPrice } from "@/src/api";

export default function Earnings() {
  const [data, setData] = useState<any>(null);
  useEffect(() => { (async () => { const r = await api.get("/provider/earnings"); setData(r.data); })(); }, []);
  const maxDay = Math.max(1, ...(data?.weekly?.map((d: any) => d.amount) || [1]));

  return (
    <SafeAreaView style={styles.c} testID="earnings-screen">
      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <Text style={styles.h1}>Earnings</Text>
        <View style={styles.bigBox}>
          <Text style={styles.label}>TOTAL EARNED</Text>
          <Text style={styles.bigNum}>{formatPrice(data?.total_cents || 0)}</Text>
          <Text style={styles.sub}>{data?.jobs_completed || 0} jobs completed</Text>
        </View>

        <View style={styles.row}>
          <View style={styles.smallBox}>
            <Text style={styles.label}>TODAY</Text>
            <Text style={styles.smallNum}>{formatPrice(data?.today_cents || 0)}</Text>
          </View>
          <View style={styles.smallBox}>
            <Text style={styles.label}>AVG / JOB</Text>
            <Text style={styles.smallNum}>{data?.jobs_completed ? formatPrice(data.total_cents / data.jobs_completed) : "₦0"}</Text>
          </View>
        </View>

        <Text style={styles.section}>LAST 7 DAYS</Text>
        <View style={styles.chart}>
          {data?.weekly?.map((d: any, i: number) => (
            <View key={i} style={styles.barCol}>
              <View style={[styles.bar, { height: Math.max(6, (d.amount / maxDay) * 130) }]} />
              <Text style={styles.barLbl}>{d.day}</Text>
              <Text style={styles.barAmt}>{formatPrice(d.amount, false)}</Text>
            </View>
          ))}
        </View>

        <View style={styles.payoutBox}>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: "800" }}>💰 Instant Payout</Text>
          <Text style={{ color: colors.textDim, fontSize: 13, marginTop: 4 }}>Cash out anytime to your Nigerian bank or wallet. Funds settle in &lt; 30 min.</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  h1: { color: colors.text, fontSize: 28, fontWeight: "800", marginBottom: 20 },
  bigBox: { backgroundColor: colors.warning, padding: 24, borderRadius: 20 },
  label: { color: "rgba(0,0,0,0.6)", fontSize: 11, fontWeight: "800", letterSpacing: 1.5 },
  bigNum: { color: "#000", fontSize: 48, fontWeight: "900", letterSpacing: -2, marginTop: 4 },
  sub: { color: "rgba(0,0,0,0.7)", fontSize: 14, fontWeight: "600" },
  row: { flexDirection: "row", gap: 12, marginTop: 12 },
  smallBox: { flex: 1, backgroundColor: colors.surface, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.border },
  smallNum: { color: colors.primary, fontSize: 28, fontWeight: "900", marginTop: 6 },
  section: { color: colors.textDim, fontSize: 11, fontWeight: "700", letterSpacing: 1.5, marginTop: 28, marginBottom: 12 },
  chart: { flexDirection: "row", justifyContent: "space-between", backgroundColor: colors.surface, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.border, height: 200, alignItems: "flex-end" },
  barCol: { alignItems: "center", flex: 1 },
  bar: { width: 16, backgroundColor: colors.primary, borderRadius: 4 },
  barLbl: { color: colors.textDim, fontSize: 11, marginTop: 6, fontWeight: "700" },
  barAmt: { color: colors.text, fontSize: 10, fontWeight: "700" },
  payoutBox: { marginTop: 20, backgroundColor: colors.surface, padding: 18, borderRadius: 16, borderWidth: 1, borderColor: colors.border },
});

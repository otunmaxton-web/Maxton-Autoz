import { useCallback, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/src/api";
import { Pro, kobo } from "@/src/services/website";

export default function ProWallet() {
  const [wallet, setWallet] = useState<any>(null);
  const [txns, setTxns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try { const r = await Pro.wallet(); setWallet(r.wallet); setTxns(r.txns); }
    catch { /* silent */ }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const [cashingOut, setCashingOut] = useState(false);

  const onCashOut = async () => {
    if (available <= 0) return;
    const feeEst = Math.max(5000, Math.ceil(available * 0.01));
    const netEst = available - feeEst;
    const proceed = typeof window !== "undefined" && window.confirm
      ? window.confirm(`Withdraw ₦${(available/100).toLocaleString()}?\nFee: ₦${(feeEst/100).toLocaleString()}\nYou'll receive ₦${(netEst/100).toLocaleString()} by bank transfer within 24 hours.`)
      : true;
    if (!proceed) return;
    setCashingOut(true);
    try {
      const r = await Pro.requestCashout(available - feeEst);
      Alert.alert("Request filed", `Cashout WD-${r.withdrawal_id} filed. Admin will complete the bank transfer within 24 hours.`);
      await load();
    } catch (e: any) {
      const err = e?.response?.data?.error;
      Alert.alert("Cashout failed",
        err === "min_amount_2000" ? "Minimum withdrawal is ₦2,000."
        : err === "insufficient_balance" ? "Not enough in your available balance."
        : err === "bank_details_missing" ? "Add your bank details in your onboarding first."
        : e?.message || "Try again in a moment.");
    } finally {
      setCashingOut(false);
    }
  };

  if (loading) return <SafeAreaView style={s.c}><View style={s.center}><ActivityIndicator color={colors.warning} /></View></SafeAreaView>;

  const available = Number(wallet?.available_kobo || 0);
  const pending = Number(wallet?.pending_kobo || 0);
  const lifetime = Number(wallet?.lifetime_kobo || 0);
  const tips = Number(wallet?.tips_kobo || 0);

  return (
    <SafeAreaView style={s.c} testID="pro-wallet">
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.warning} />}>
        <Text style={s.h1}>Wallet</Text>

        <View style={s.hero}>
          <Text style={s.heroLabel}>AVAILABLE BALANCE</Text>
          <Text style={s.heroValue}>{kobo(available)}</Text>
          <TouchableOpacity testID="pro-cashout" onPress={onCashOut} style={[s.cta, (available <= 0 || cashingOut) && { opacity: 0.5 }]} disabled={available <= 0 || cashingOut}>
            <Ionicons name="cash-outline" size={16} color={colors.warning} />
            <Text style={s.ctaText}>{cashingOut ? "SUBMITTING…" : "CASH OUT NOW"}</Text>
          </TouchableOpacity>
        </View>

        <View style={s.rowStat}>
          <View style={s.stat}>
            <Text style={s.statLabel}>PENDING</Text>
            <Text style={s.statValue}>{kobo(pending)}</Text>
          </View>
          <View style={s.stat}>
            <Text style={s.statLabel}>TIPS</Text>
            <Text style={s.statValue}>{kobo(tips)}</Text>
          </View>
        </View>
        <View style={[s.rowStat, { marginTop: 8 }]}>
          <View style={[s.stat, { flex: 1 }]}>
            <Text style={s.statLabel}>LIFETIME EARNINGS</Text>
            <Text style={s.statValue}>{kobo(lifetime)}</Text>
          </View>
        </View>

        <Text style={s.section}>LEDGER</Text>
        {txns.length === 0 ? (
          <Text style={s.emptyText}>No transactions yet. Complete a job to see it here.</Text>
        ) : txns.map((t: any) => {
          const icon = t.type === "payout" ? "arrow-down-circle" : t.type === "tip" ? "gift" : t.type === "withdrawal" ? "arrow-up-circle" : "swap-horizontal";
          const positive = t.amount_kobo > 0;
          return (
            <View key={t.id} style={s.txn}>
              <Ionicons name={icon as any} size={22} color={positive ? colors.success : colors.textDim} />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={s.txnDesc}>{t.description || t.type}</Text>
                <Text style={s.txnDate}>{new Date(t.created_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</Text>
              </View>
              <Text style={[s.txnAmount, !positive && { color: colors.textDim }]}>{positive ? "+" : ""}{kobo(t.amount_kobo)}</Text>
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
  h1: { color: colors.text, fontSize: 24, fontWeight: "800", marginBottom: 12 },
  hero: { backgroundColor: colors.warning, borderRadius: 22, padding: 22, alignItems: "flex-start" },
  heroLabel: { color: "rgba(255,255,255,0.85)", fontSize: 11, fontWeight: "800", letterSpacing: 1.2 },
  heroValue: { color: "#fff", fontSize: 40, fontWeight: "900", marginTop: 6 },
  cta: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#fff", paddingHorizontal: 18, paddingVertical: 12, borderRadius: 100, marginTop: 14 },
  ctaText: { color: colors.warning, fontWeight: "900", fontSize: 12, letterSpacing: 1 },
  rowStat: { flexDirection: "row", gap: 10, marginTop: 12 },
  stat: { flex: 1, backgroundColor: colors.surface, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: colors.border },
  statLabel: { color: colors.textDim, fontSize: 10, fontWeight: "800", letterSpacing: 1 },
  statValue: { color: colors.text, fontSize: 20, fontWeight: "900", marginTop: 4 },
  section: { color: colors.textDim, fontSize: 10, fontWeight: "800", letterSpacing: 1.2, marginTop: 24, marginBottom: 10 },
  emptyText: { color: colors.textDim, fontSize: 13, textAlign: "center", padding: 20 },
  txn: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, padding: 12, borderRadius: 10, marginBottom: 8, borderWidth: 1, borderColor: colors.borderSoft },
  txnDesc: { color: colors.text, fontWeight: "700", fontSize: 13 },
  txnDate: { color: colors.textDim, fontSize: 11, marginTop: 2 },
  txnAmount: { color: colors.success, fontWeight: "900", fontSize: 14 },
});

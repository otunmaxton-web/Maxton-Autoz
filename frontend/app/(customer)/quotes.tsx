/**
 * Customer Quotes — read-only list of the caller's own quote requests.
 * A quote is a "please give me a price" ask that hasn't been booked yet.
 * When the pro/admin responds, the customer sees status updates here
 * (Received → Reviewed → Quoted → Accepted/Declined).
 *
 * Per the Role-Based Dashboard Restructure v2 spec: customers have NO chat.
 * Everything happens via status updates (this screen), push notifications,
 * SMS, and email.
 */
import { useEffect, useState, useCallback } from "react";
import { View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, Stack } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/src/api";
import { Quotes, type Quote } from "@/src/services/website";

function statusColor(status: string) {
  const s = status.toLowerCase();
  if (s === "quoted" || s === "accepted") return "#10b981";
  if (s === "reviewed") return "#f59e0b";
  if (s === "declined" || s === "cancelled") return "#ef4444";
  return "#3b82f6"; // received / pending / default
}

function statusLabel(status: string) {
  const map: Record<string, string> = {
    received: "Received",
    reviewed: "Under review",
    quoted: "Quote ready",
    accepted: "Accepted",
    declined: "Declined",
    cancelled: "Cancelled",
    pending: "Pending",
  };
  return map[status.toLowerCase()] || status;
}

export default function CustomerQuotes() {
  const router = useRouter();
  const [items, setItems] = useState<Quote[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const rows = await Quotes.mine();
      setItems(rows);
    } catch {
      // Silent — empty state is meaningful.
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return (
      <SafeAreaView style={s.c}><View style={s.center}><ActivityIndicator color={colors.primary} /></View></SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.c} edges={["top"]} testID="customer-quotes">
      <Stack.Screen options={{ headerShown: false }} />
      <View style={s.header}>
        <Text style={s.title}>Quotes</Text>
        <Text style={s.subtitle}>Custom price requests you&apos;ve submitted.</Text>
      </View>
      {items.length === 0 ? (
        <View style={s.empty}>
          <Ionicons name="document-text-outline" color={colors.textDim} size={48} />
          <Text style={s.emptyTitle}>No quotes yet</Text>
          <Text style={s.emptySub}>Request a custom quote from any service that shows &quot;Get a quote&quot; instead of a fixed price.</Text>
          <TouchableOpacity onPress={() => router.push("/(customer)/home" as any)} style={s.emptyBtn} testID="quotes-goto-home">
            <Text style={s.emptyBtnTxt}>Browse services</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(q) => q.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.primary} />}
          renderItem={({ item }) => (
            <View style={s.card} testID={`quote-${item.id}`}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Text style={s.cardTitle} numberOfLines={1}>{item.service}</Text>
                <View style={[s.badge, { backgroundColor: statusColor(item.status) + "22", borderColor: statusColor(item.status) }]}>
                  <Text style={[s.badgeTxt, { color: statusColor(item.status) }]}>{statusLabel(item.status)}</Text>
                </View>
              </View>
              <Text style={s.cardVehicle}>{item.vehicle || "No vehicle info"}</Text>
              {!!item.description && <Text style={s.cardDesc} numberOfLines={3}>{item.description}</Text>}
              <View style={s.cardFoot}>
                <Text style={s.cardMeta}>{new Date(item.created_at).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" })}</Text>
                {item.photo_count > 0 && (
                  <View style={s.photoBadge}>
                    <Ionicons name="image-outline" color={colors.textDim} size={12} />
                    <Text style={s.photoBadgeTxt}>{item.photo_count} photo{item.photo_count === 1 ? "" : "s"}</Text>
                  </View>
                )}
              </View>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 12 },
  title: { color: colors.text, fontSize: 26, fontWeight: "800" },
  subtitle: { color: colors.textDim, fontSize: 13, marginTop: 4 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
  emptyTitle: { color: colors.text, fontWeight: "700", fontSize: 16, marginTop: 12 },
  emptySub: { color: colors.textDim, fontSize: 13, marginTop: 6, textAlign: "center", lineHeight: 18 },
  emptyBtn: { marginTop: 20, backgroundColor: colors.primary, paddingHorizontal: 22, paddingVertical: 12, borderRadius: 100 },
  emptyBtnTxt: { color: "#fff", fontWeight: "800" },
  card: { backgroundColor: colors.surface, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: colors.border, marginBottom: 10 },
  cardTitle: { color: colors.text, fontWeight: "700", fontSize: 15, flex: 1, marginRight: 8 },
  cardVehicle: { color: colors.textDim, fontSize: 12, marginTop: 4 },
  cardDesc: { color: colors.text, fontSize: 13, marginTop: 8, lineHeight: 18 },
  cardFoot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.05)" },
  cardMeta: { color: colors.textDim, fontSize: 11 },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 100, borderWidth: 1 },
  badgeTxt: { fontSize: 10, fontWeight: "800", letterSpacing: 0.5 },
  photoBadge: { flexDirection: "row", alignItems: "center", gap: 4 },
  photoBadgeTxt: { color: colors.textDim, fontSize: 11 },
});

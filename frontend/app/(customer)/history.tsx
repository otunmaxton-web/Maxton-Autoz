import { useEffect, useState, useCallback } from "react";
import { View, Text, FlatList, TouchableOpacity, StyleSheet, RefreshControl } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, colors, formatPrice } from "@/src/api";

export default function History() {
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    setRefreshing(true);
    try { const r = await api.get("/bookings"); setItems(r.data.bookings); } catch {}
    setRefreshing(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <SafeAreaView style={styles.c} testID="history-screen">
      <Text style={styles.h1}>Service History</Text>
      <FlatList
        data={items}
        keyExtractor={i => i.booking_id}
        contentContainerStyle={{ padding: 16, paddingTop: 8 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={colors.textDim} />}
        ListEmptyComponent={<Text style={styles.empty}>No bookings yet. Request your first rescue!</Text>}
        renderItem={({ item }) => (
          <TouchableOpacity testID={`history-${item.booking_id}`} style={styles.card}
            onPress={() => router.push({ pathname: "/(customer)/tracking", params: { bookingId: item.booking_id } })}>
            <View style={{ flex: 1 }}>
              <Text style={styles.svcName}>{item.service_name}</Text>
              <Text style={styles.svcDate}>{new Date(item.created_at).toLocaleDateString()}</Text>
              <Text style={styles.svcMeta}>{item.provider_name || "Unassigned"}</Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={styles.price}>{formatPrice(item.price)}</Text>
              <View style={[styles.statusPill, { backgroundColor: item.status === "completed" ? colors.success : item.status === "cancelled" ? colors.emergency : colors.primary }]}>
                <Text style={styles.statusText}>{item.status}</Text>
              </View>
            </View>
          </TouchableOpacity>
        )}
      />
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  h1: { color: colors.text, fontSize: 28, fontWeight: "800", paddingHorizontal: 20, paddingTop: 20 },
  empty: { color: colors.textDim, textAlign: "center", marginTop: 60 },
  card: { flexDirection: "row", backgroundColor: colors.surface, borderRadius: 16, padding: 16, marginBottom: 10, borderWidth: 1, borderColor: colors.border },
  svcName: { color: colors.text, fontSize: 16, fontWeight: "700" },
  svcDate: { color: colors.textDim, fontSize: 12, marginTop: 4 },
  svcMeta: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  price: { color: colors.primary, fontSize: 20, fontWeight: "900" },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100, marginTop: 6 },
  statusText: { color: colors.text, fontSize: 10, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.8 },
});

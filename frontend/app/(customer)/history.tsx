import { useEffect, useState, useCallback, useMemo } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, RefreshControl, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { api, colors, formatPrice } from "@/src/api";

// NOTE: Bookings stay on the FastAPI backend for now. The mobile app's
// emergency-rescue booking flow needs sub_service_id, GPS, kobo pricing and
// provider assignment which the website's lighter `bookings` schema doesn't
// model yet. Vehicles + Auth already moved to the website (single source).
type Booking = { booking_id: string; service_name: string; service_id?: string; status: string; price?: number; created_at?: string; provider_name?: string };

function statusTone(s: string) {
  if (s === "completed") return colors.success;
  if (s === "cancelled") return colors.emergency;
  return colors.primary;
}
function statusLabel(s: string) {
  return s.replace("_", " ").toUpperCase();
}

export default function History() {
  const router = useRouter();
  const [items, setItems] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<"all" | "completed" | "active" | "cancelled">("all");

  const load = useCallback(async () => {
    try { const r = await api.get("/bookings"); setItems(r.data.bookings || []); } catch {}
    setLoading(false); setRefreshing(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    if (filter === "all") return items;
    if (filter === "active") return items.filter(i => !["completed", "cancelled"].includes(i.status));
    return items.filter(i => i.status === filter);
  }, [items, filter]);

  const totalSpent = useMemo(() => items.filter(i => i.status === "completed").reduce((s, i) => s + (i.price || 0), 0), [items]);
  const totalCount = items.length;
  const completedCount = useMemo(() => items.filter(i => i.status === "completed").length, [items]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID="history-screen">
      {/* Navy hero with totals */}
      <SafeAreaView edges={["top"]} style={styles.hero}>
        <View style={styles.heroTop}>
          <TouchableOpacity onPress={() => router.back()} hitSlop={10} style={styles.backBtn} testID="history-back">
            <Ionicons name="chevron-back" size={22} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.heroTitle}>Service history</Text>
          <View style={{ width: 36 }} />
        </View>
        <View style={styles.heroStats}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroLabel}>LIFETIME SPENT</Text>
            <Text style={styles.heroValue}>{formatPrice(totalSpent)}</Text>
          </View>
          <View style={styles.heroDivider} />
          <View style={{ flex: 1, alignItems: "flex-end" }}>
            <Text style={styles.heroLabel}>JOBS</Text>
            <Text style={styles.heroValue}>{completedCount}<Text style={styles.heroValueDim}>/{totalCount}</Text></Text>
          </View>
        </View>
      </SafeAreaView>

      <ScrollView
        contentContainerStyle={{ paddingTop: 20, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.textDim} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Filter chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
          {(["all", "active", "completed", "cancelled"] as const).map(f => {
            const active = filter === f;
            return (
              <TouchableOpacity key={f} testID={`filter-${f}`} onPress={() => setFilter(f)} activeOpacity={0.7}
                style={[styles.chip, active && styles.chipActive]}>
                <Text style={[styles.chipText, active && { color: colors.onPrimary }]}>{f === "all" ? "All" : f.charAt(0).toUpperCase() + f.slice(1)}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {loading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 32 }} />
        ) : filtered.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="time-outline" size={36} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No bookings yet</Text>
            <Text style={styles.emptySub}>Your rescue history will appear here.</Text>
          </View>
        ) : (
          <View style={styles.list}>
            {filtered.map((b, i) => (
              <TouchableOpacity
                key={b.booking_id}
                testID={`history-${b.booking_id}`}
                onPress={() => router.push({ pathname: "/(customer)/tracking", params: { bookingId: b.booking_id } })}
                style={[styles.row, i !== filtered.length - 1 && styles.rowDivider]}
                activeOpacity={0.55}
              >
                <View style={styles.rowIcon}>
                  <Ionicons name="receipt-outline" size={20} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{b.service_name}</Text>
                  <Text style={styles.rowSub}>
                    {b.created_at ? new Date(b.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : ""}
                    {b.provider_name ? ` · ${b.provider_name}` : ""}
                  </Text>
                  <View style={[styles.statusPill, { borderColor: statusTone(b.status) }]}>
                    <View style={[styles.statusDot, { backgroundColor: statusTone(b.status) }]} />
                    <Text style={[styles.statusText, { color: statusTone(b.status) }]}>{statusLabel(b.status)}</Text>
                  </View>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={styles.rowAmount}>{formatPrice(b.price || 0)}</Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.textMuted} style={{ marginTop: 6 }} />
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.primary, paddingHorizontal: 16, paddingBottom: 22 },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 4 },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" },
  heroTitle: { color: "#fff", fontSize: 16, fontWeight: "700" },
  heroStats: { flexDirection: "row", alignItems: "center", marginTop: 26 },
  heroLabel: { color: "rgba(255,255,255,0.78)", fontSize: 10, fontWeight: "800", letterSpacing: 1.2 },
  heroValue: { color: "#fff", fontSize: 26, fontWeight: "900", marginTop: 4, letterSpacing: -0.6 },
  heroValueDim: { color: "rgba(255,255,255,0.6)", fontSize: 18, fontWeight: "700" },
  heroDivider: { width: 1, height: 36, backgroundColor: "rgba(255,255,255,0.2)", marginHorizontal: 16 },

  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 100, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.textDim, fontWeight: "700", fontSize: 12 },

  list: { marginHorizontal: 20, marginTop: 14, backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.borderSoft, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "flex-start", paddingHorizontal: 14, paddingVertical: 14, gap: 12 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  rowIcon: { width: 38, height: 38, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  rowTitle: { color: colors.text, fontSize: 14, fontWeight: "700" },
  rowSub: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  rowAmount: { color: colors.text, fontSize: 14, fontWeight: "800" },
  statusPill: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 100, borderWidth: 1, alignSelf: "flex-start", marginTop: 6 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 9, fontWeight: "800", letterSpacing: 0.5 },

  empty: { padding: 60, alignItems: "center", gap: 8 },
  emptyTitle: { color: colors.text, fontSize: 15, fontWeight: "700", marginTop: 8 },
  emptySub: { color: colors.textDim, fontSize: 13, textAlign: "center" },
});

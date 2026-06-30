/**
 * Admin — Reviews moderation. Lists pending (approved=false) reviews and lets
 * admins approve or delete each row.
 *
 * Hits the Netlify endpoint:
 *   GET    /api/admin/service-reviews
 *   PATCH  /api/admin/service-reviews   body: { id, approved: true }
 *   DELETE /api/admin/service-reviews   body: { id }
 */
import { useEffect, useState, useCallback } from "react";
import {
  View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator,
  RefreshControl, Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/src/api";
import { websiteApi } from "@/src/services/website";

type Review = {
  id: number;
  serviceSlug: string;
  customerName: string;
  rating: number;
  comment: string;
  approved: boolean;
  createdAt: string;
};

export default function AdminReviews() {
  const router = useRouter();
  const [rows, setRows] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setError("");
      const r = await websiteApi.get("/admin/service-reviews");
      const list = Array.isArray(r.data?.reviews) ? r.data.reviews : [];
      setRows(list);
    } catch (e: any) {
      const status = e?.response?.status;
      setError(status === 403 ? "Admin access only." : (e?.response?.data?.error || "Failed to load"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const approve = async (r: Review) => {
    setBusyId(r.id);
    try {
      await websiteApi.patch("/admin/service-reviews", { id: r.id, approved: true });
      setRows((rs) => rs.filter((x) => x.id !== r.id));
    } catch (e: any) {
      Alert.alert("Could not approve", e?.response?.data?.error || "Try again.");
    } finally {
      setBusyId(null);
    }
  };
  const reject = async (r: Review) => {
    Alert.alert("Delete review?", "This cannot be undone.", [
      { text: "Keep" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          setBusyId(r.id);
          try {
            await websiteApi.delete("/admin/service-reviews", { data: { id: r.id } });
            setRows((rs) => rs.filter((x) => x.id !== r.id));
          } catch (e: any) {
            Alert.alert("Could not delete", e?.response?.data?.error || "Try again.");
          } finally {
            setBusyId(null);
          }
        },
      },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID="admin-reviews">
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView edges={["top"]} style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} testID="reviews-back">
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Pending Reviews</Text>
        <View style={{ width: 36 }} />
      </SafeAreaView>

      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.textDim} />
        }
      >
        {loading ? (
          <View style={{ paddingTop: 40, alignItems: "center" }}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : error ? (
          <View style={styles.empty}>
            <Ionicons name="cloud-offline-outline" size={42} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>Could not load</Text>
            <Text style={styles.emptySub}>{error}</Text>
          </View>
        ) : rows.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="checkmark-circle-outline" size={42} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>All caught up</Text>
            <Text style={styles.emptySub}>No reviews waiting for moderation.</Text>
          </View>
        ) : (
          rows.map((r) => (
            <View key={r.id} style={styles.card} testID={`pending-review-${r.id}`}>
              <View style={styles.cardHead}>
                <Text style={styles.cardName} numberOfLines={1}>{r.customerName || "Anonymous"}</Text>
                <View style={styles.stars}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Ionicons key={n} name={n <= r.rating ? "star" : "star-outline"} size={12} color={n <= r.rating ? colors.primary : colors.textMuted} />
                  ))}
                </View>
              </View>
              <Text style={styles.cardMeta}>For: {r.serviceSlug} · {new Date(r.createdAt).toLocaleDateString()}</Text>
              <Text style={styles.cardBody} numberOfLines={6}>{r.comment || "(no comment)"}</Text>
              <View style={styles.cardFoot}>
                <TouchableOpacity
                  testID={`reject-${r.id}`}
                  onPress={() => reject(r)}
                  style={styles.btnGhost}
                  disabled={busyId === r.id}
                >
                  <Ionicons name="trash-outline" size={14} color={colors.text} />
                  <Text style={styles.btnGhostText}>Delete</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  testID={`approve-${r.id}`}
                  onPress={() => approve(r)}
                  style={styles.btnPrimary}
                  disabled={busyId === r.id}
                >
                  {busyId === r.id ? (
                    <ActivityIndicator size="small" color={colors.onPrimary} />
                  ) : (
                    <>
                      <Ionicons name="checkmark" size={14} color={colors.onPrimary} />
                      <Text style={styles.btnPrimaryText}>Approve</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingBottom: 10, backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  backBtn: { width: 36, height: 36, borderRadius: 100, justifyContent: "center", alignItems: "center", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft },
  headerTitle: { flex: 1, color: colors.text, fontSize: 16, fontWeight: "900", textAlign: "center" },

  card: { padding: 14, backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.borderSoft, gap: 6 },
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  cardName: { color: colors.text, fontSize: 14, fontWeight: "800", flexShrink: 1 },
  cardMeta: { color: colors.textDim, fontSize: 11, fontWeight: "700" },
  cardBody: { color: colors.text, fontSize: 13, lineHeight: 18 },
  stars: { flexDirection: "row", gap: 2 },
  cardFoot: { flexDirection: "row", justifyContent: "flex-end", gap: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.borderSoft, marginTop: 6 },
  btnGhost: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 100, borderWidth: 1, borderColor: colors.borderSoft },
  btnGhostText: { color: colors.text, fontSize: 12, fontWeight: "900" },
  btnPrimary: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 100, backgroundColor: colors.primary, minWidth: 110, justifyContent: "center" },
  btnPrimaryText: { color: colors.onPrimary, fontSize: 12, fontWeight: "900" },

  empty: { padding: 40, alignItems: "center", gap: 8 },
  emptyTitle: { color: colors.text, fontSize: 14, fontWeight: "800" },
  emptySub: { color: colors.textDim, fontSize: 13, textAlign: "center" },
});

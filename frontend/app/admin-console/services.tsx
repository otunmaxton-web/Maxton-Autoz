/**
 * Admin — Services list. Read + toggle active.
 *
 * Hits the same Netlify Function endpoints as the website admin:
 *   GET    /api/services                       (public catalog read)
 *   POST   /api/admin/services?op=toggle&id=N  (admin-only toggle active)
 *
 * Full create/edit/delete is intentionally deferred to a follow-up. The website
 * remains the primary admin surface for those heavy operations.
 */
import { useEffect, useState, useCallback } from "react";
import {
  View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator,
  RefreshControl, Switch, Alert, TextInput,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/src/api";
import { websiteApi } from "@/src/services/website";

const NAVY = "#0F1B3D";

type SvcRow = {
  id: number;
  slug: string;
  parent_slug: string | null;
  name: string;
  short_description: string;
  category: string;
  active: boolean;
  base_price_kobo: number | null;
  position: number;
};

function toRow(r: any): SvcRow {
  return {
    id: Number(r.id),
    slug: String(r.slug),
    parent_slug: r.parent_slug ?? null,
    name: String(r.name),
    short_description: String(r.short_description || r.shortDescription || ""),
    category: String(r.category || ""),
    active: r.active !== false,
    base_price_kobo: r.base_price_kobo ?? r.basePriceKobo ?? null,
    position: Number(r.position ?? r.display_order ?? 0),
  };
}

export default function AdminServices() {
  const router = useRouter();
  const [rows, setRows] = useState<SvcRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setError("");
      const r = await websiteApi.get("/services?include=all");
      const list = Array.isArray(r.data?.services) ? r.data.services : Array.isArray(r.data?.categories)
        ? r.data.categories.flatMap((c: any) => [c, ...(c.subservices || [])])
        : Array.isArray(r.data) ? r.data : [];
      setRows(list.map(toRow));
    } catch (e: any) {
      setError(e?.response?.data?.error || e?.message || "Failed to load");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const toggle = async (row: SvcRow) => {
    setTogglingId(row.id);
    try {
      const r = await websiteApi.post(`/admin/services?op=toggle&id=${row.id}`);
      const newActive = !!r.data?.is_active;
      setRows((rs) => rs.map((x) => (x.id === row.id ? { ...x, active: newActive } : x)));
    } catch (e: any) {
      const status = e?.response?.status;
      Alert.alert(
        "Could not toggle",
        status === 403 ? "Admin access only." : (e?.response?.data?.error || "Try again."),
      );
    } finally {
      setTogglingId(null);
    }
  };

  const filtered = rows.filter((r) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return r.name.toLowerCase().includes(q) || r.slug.includes(q) || r.category.toLowerCase().includes(q);
  });

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID="admin-services">
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView edges={["top"]} style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} testID="svcs-back">
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Services</Text>
        <View style={{ width: 36 }} />
      </SafeAreaView>

      <View style={styles.heroStrip}>
        <View style={styles.heroDot} />
        <Text style={styles.heroEyebrow}>CATALOG</Text>
      </View>

      <View style={styles.searchWrap}>
        <Ionicons name="search" size={16} color={colors.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search services…"
          placeholderTextColor={colors.textMuted}
          style={styles.search}
          autoCorrect={false}
          autoCapitalize="none"
        />
        {query.length > 0 ? (
          <TouchableOpacity onPress={() => setQuery("")} hitSlop={8}>
            <Ionicons name="close-circle" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        ) : null}
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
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
        ) : filtered.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="layers-outline" size={42} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No services</Text>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            <Text style={styles.metaLine}>{filtered.length} of {rows.length} — toggle to enable/disable</Text>
            {filtered.map((r) => (
              <View key={r.id} style={styles.row} testID={`svc-${r.slug}`}>
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={styles.rowHead}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{r.name}</Text>
                    {r.parent_slug ? null : <View style={styles.catBadge}><Text style={styles.catBadgeText}>CATEGORY</Text></View>}
                  </View>
                  <Text style={styles.rowSlug} numberOfLines={1}>{r.slug}</Text>
                  {r.short_description ? (
                    <Text style={styles.rowSub} numberOfLines={2}>{r.short_description}</Text>
                  ) : null}
                </View>
                <View style={styles.rowRight}>
                  {togglingId === r.id ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Switch
                      value={r.active}
                      onValueChange={() => toggle(r)}
                      trackColor={{ false: colors.borderSoft, true: colors.primary }}
                      thumbColor="#fff"
                      testID={`svc-toggle-${r.slug}`}
                    />
                  )}
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingBottom: 10, backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  backBtn: { width: 36, height: 36, borderRadius: 100, justifyContent: "center", alignItems: "center", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft },
  headerTitle: { flex: 1, color: colors.text, fontSize: 16, fontWeight: "900", textAlign: "center" },

  heroStrip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 4 },
  heroDot: { width: 5, height: 5, borderRadius: 5, backgroundColor: NAVY },
  heroEyebrow: { color: colors.textDim, fontSize: 10, fontWeight: "900", letterSpacing: 1.6 },

  searchWrap: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 16, marginTop: 12, marginBottom: 8, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 100, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft },
  search: { flex: 1, color: colors.text, fontSize: 14, paddingVertical: 0 },

  metaLine: { color: colors.textDim, fontSize: 11, fontWeight: "700", marginVertical: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.borderSoft },
  rowHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  rowTitle: { color: colors.text, fontSize: 14, fontWeight: "900", flexShrink: 1 },
  rowSlug: { color: colors.textDim, fontSize: 11, fontWeight: "600" },
  rowSub: { color: colors.textDim, fontSize: 12, lineHeight: 16, marginTop: 2 },
  rowRight: { paddingLeft: 8 },
  catBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: NAVY },
  catBadgeText: { color: "#E0B96A", fontSize: 9, fontWeight: "900", letterSpacing: 0.6 },

  empty: { padding: 40, alignItems: "center", gap: 8 },
  emptyTitle: { color: colors.text, fontSize: 14, fontWeight: "800" },
  emptySub: { color: colors.textDim, fontSize: 13, textAlign: "center" },
});

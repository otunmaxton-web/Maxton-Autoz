import { useEffect, useState, useCallback } from "react";
import {
  View, Text, TouchableOpacity, ScrollView, StyleSheet, RefreshControl,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter, Stack } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/src/api";
import { Catalog, type ServiceCategory, type Subservice } from "@/src/services/website";

/**
 * Subservice list screen for a category.
 *
 * Route: /(customer)/services/[slug]
 *   - [slug] = category slug (e.g. "mobile_mechanic", "tire_change")
 *
 * Renders the category header + a vertical list of bookable subservices
 * with pricing band, ETA and featured tags. Tap a row -> service detail.
 *
 * UX:
 *   - Pull-to-refresh
 *   - Skeleton loader on first load
 *   - Empty state if category has no active subs (defensive)
 */

function iconForCategory(name: string): keyof typeof Ionicons.glyphMap {
  const m: Record<string, keyof typeof Ionicons.glyphMap> = {
    wrench: "construct-outline",
    truck: "car-sport-outline",
    circle: "disc-outline",
    "battery-charging": "battery-charging-outline",
    car: "car-outline",
    key: "key-outline",
    "alert-circle": "warning-outline",
    clipboard: "clipboard-outline",
  };
  return m[name] || "construct-outline";
}

function formatNaira(kobo: number | null | undefined): string {
  if (kobo == null) return "Quote";
  return `\u20A6${(kobo / 100).toLocaleString()}`;
}

function priceBand(sub: Subservice): string {
  if (sub.custom_quote || (sub.base_price_kobo == null && sub.min_price_kobo == null)) return "Custom Quote";
  if (sub.min_price_kobo && sub.max_price_kobo) {
    return `${formatNaira(sub.min_price_kobo)} – ${formatNaira(sub.max_price_kobo)}`;
  }
  return `From ${formatNaira(sub.base_price_kobo ?? sub.min_price_kobo)}`;
}

export default function CategoryScreen() {
  const router = useRouter();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const [category, setCategory] = useState<ServiceCategory | null>(null);
  const [subs, setSubs] = useState<Subservice[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!slug) return;
    try {
      setError("");
      const r = await Catalog.category(String(slug));
      setCategory(r.category);
      setSubs(r.subservices || []);
    } catch (e: any) {
      setError(e?.message || "Could not load services");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [slug]);
  useEffect(() => { load(); }, [load]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID={`category-${slug}`}>
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView edges={["top"]} style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} testID="category-back">
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>{category?.name || "Services"}</Text>
          {category?.short_description ? (
            <Text style={styles.subtitle} numberOfLines={2}>{category.short_description}</Text>
          ) : null}
        </View>
      </SafeAreaView>

      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); load(); }}
            tintColor={colors.textDim}
          />
        }
      >
        {loading ? (
          <SkeletonList />
        ) : error ? (
          <View style={styles.empty}>
            <Ionicons name="cloud-offline-outline" size={48} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>Could not load</Text>
            <Text style={styles.emptySub}>{error}</Text>
          </View>
        ) : subs.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="layers-outline" size={48} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No services yet</Text>
            <Text style={styles.emptySub}>Check back soon — we’re adding more options here.</Text>
          </View>
        ) : (
          subs.map((sub) => (
            <TouchableOpacity
              key={sub.id}
              testID={`sub-${sub.slug}`}
              activeOpacity={0.7}
              style={styles.card}
              onPress={() => router.push({ pathname: "/(customer)/services/[slug]/[sub]", params: { slug: String(slug), sub: sub.slug } })}
            >
              <View style={styles.cardIcon}>
                <Ionicons name={iconForCategory(sub.icon || category?.icon || "wrench")} size={20} color={colors.primary} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.cardTitle} numberOfLines={1}>{sub.name}</Text>
                {sub.short_description ? (
                  <Text style={styles.cardSub} numberOfLines={2}>{sub.short_description}</Text>
                ) : null}
                <View style={styles.metaRow}>
                  <View style={styles.metaPill}>
                    <Ionicons name="cash-outline" size={11} color={colors.primary} />
                    <Text style={styles.metaText}>{priceBand(sub)}</Text>
                  </View>
                  {sub.estimated_duration_min ? (
                    <View style={styles.metaPill}>
                      <Ionicons name="time-outline" size={11} color={colors.textDim} />
                      <Text style={[styles.metaText, { color: colors.textDim }]}>~{sub.estimated_duration_min}m</Text>
                    </View>
                  ) : null}
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          ))
        )}
      </ScrollView>
    </View>
  );
}

function SkeletonList() {
  // Three pulse-style rows. We don't import a library -- a soft activity
  // indicator + 3 grey cards is enough to telegraph the load state.
  return (
    <View style={{ gap: 12 }}>
      <ActivityIndicator color={colors.primary} />
      {[0, 1, 2].map((i) => (
        <View key={i} style={[styles.card, { opacity: 0.4 }]}>
          <View style={[styles.cardIcon, { backgroundColor: colors.borderSoft }]} />
          <View style={{ flex: 1, gap: 6 }}>
            <View style={{ height: 14, backgroundColor: colors.borderSoft, borderRadius: 6, width: "60%" }} />
            <View style={{ height: 11, backgroundColor: colors.borderSoft, borderRadius: 6, width: "85%" }} />
            <View style={{ height: 11, backgroundColor: colors.borderSoft, borderRadius: 6, width: "40%" }} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingBottom: 14, gap: 12, backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  backBtn: { width: 36, height: 36, borderRadius: 100, justifyContent: "center", alignItems: "center", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft },
  title: { color: colors.text, fontSize: 18, fontWeight: "900", letterSpacing: -0.4 },
  subtitle: { color: colors.textDim, fontSize: 12, marginTop: 2 },

  card: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.borderSoft, marginBottom: 10 },
  cardIcon: { width: 40, height: 40, borderRadius: 10, backgroundColor: colors.primarySoft, justifyContent: "center", alignItems: "center" },
  cardTitle: { color: colors.text, fontWeight: "800", fontSize: 15 },
  cardSub: { color: colors.textDim, fontSize: 12, lineHeight: 16 },

  metaRow: { flexDirection: "row", gap: 6, marginTop: 4, flexWrap: "wrap" },
  metaPill: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 100, backgroundColor: colors.primarySoft },
  metaText: { color: colors.primary, fontSize: 11, fontWeight: "700" },

  empty: { padding: 40, alignItems: "center", gap: 8 },
  emptyTitle: { color: colors.text, fontSize: 15, fontWeight: "800", marginTop: 6 },
  emptySub: { color: colors.textDim, fontSize: 13, textAlign: "center", lineHeight: 18 },
});

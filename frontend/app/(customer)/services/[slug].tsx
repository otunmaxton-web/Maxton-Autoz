import { useEffect, useState, useCallback, useMemo } from "react";
import {
  View, Text, TouchableOpacity, ScrollView, StyleSheet, RefreshControl,
  ActivityIndicator, TextInput,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter, Stack } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/src/api";
import { Catalog, type ServiceCategory, type Subservice, isComingSoon } from "@/src/services/website";

/**
 * Category landing screen (mobile parity with website /services/[slug]).
 *
 * Mirrors the website CategoryLanding + CategorySubGrid component:
 *   • Breadcrumb row (Home › Services › Category)
 *   • Banner hero (eyebrow, title, description, sub-count, insured pill)
 *   • Searchable list of sub-services
 *   • Each card: name, short description, "From ₦X" or "Custom quote",
 *     ETA pill, View details + Book Now actions
 *
 * Top-level categories themselves are intentionally NOT bookable — only
 * sub-services are. That contract is enforced by routing the Book Now
 * action to the sub-service detail screen (NOT directly to /booking).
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

/** Cheapest active price across all sub-services (for the "Starting at" hero pill). */
function startingAtKobo(subs: Subservice[]): number | null {
  const prices = subs
    .filter((s) => !s.custom_quote)
    .map((s) => s.min_price_kobo ?? s.base_price_kobo)
    .filter((p): p is number => p != null);
  if (prices.length === 0) return null;
  return Math.min(...prices);
}

export default function CategoryScreen() {
  const router = useRouter();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const [category, setCategory] = useState<ServiceCategory | null>(null);
  const [subs, setSubs] = useState<Subservice[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return subs;
    return subs.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.short_description || "").toLowerCase().includes(q),
    );
  }, [subs, query]);

  const startingKobo = useMemo(() => startingAtKobo(subs), [subs]);
  const subCount = subs.length;

  // Coming-soon categories are browsable in the catalog but never bookable.
  if (isComingSoon(String(slug || ""))) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center", padding: 32 }} testID={`category-${slug}`}>
        <Stack.Screen options={{ headerShown: false }} />
        <SafeAreaView edges={["top"]} style={{ position: "absolute", top: 0, left: 0, right: 0, padding: 16 }}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} testID="category-back">
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </TouchableOpacity>
        </SafeAreaView>
        <Ionicons name="time-outline" size={48} color={colors.textDim} />
        <Text style={{ color: colors.text, fontSize: 22, fontWeight: "900", marginTop: 16, letterSpacing: 1 }}>COMING SOON</Text>
        <Text style={{ color: colors.textDim, fontSize: 14, marginTop: 8, textAlign: "center", lineHeight: 20 }}>
          This service will be available in a future release.
        </Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID={`category-${slug}`}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Compact header bar */}
      <SafeAreaView edges={["top"]} style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} testID="category-back">
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {category?.name || "Services"}
        </Text>
        <View style={{ width: 36 }} />
      </SafeAreaView>

      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); load(); }}
            tintColor={colors.textDim}
          />
        }
      >
        {/* Breadcrumb */}
        <View style={styles.breadcrumb} testID="breadcrumb">
          <TouchableOpacity onPress={() => router.replace("/(customer)/home")}>
            <Text style={styles.breadDim}>Home</Text>
          </TouchableOpacity>
          <Ionicons name="chevron-forward" size={11} color={colors.textMuted} />
          <Text style={styles.breadDim}>Services</Text>
          <Ionicons name="chevron-forward" size={11} color={colors.textMuted} />
          <Text style={styles.breadCurrent} numberOfLines={1}>{category?.name || "…"}</Text>
        </View>

        {/* Hero banner (parity with website CategoryLanding banner) */}
        <View style={styles.hero} testID="category-hero">
          <View style={styles.heroEyebrowWrap}>
            <View style={styles.heroDot} />
            <Text style={styles.heroEyebrow}>CATEGORY</Text>
          </View>
          <View style={styles.heroTitleRow}>
            <View style={styles.heroIconWrap}>
              <Ionicons name={iconForCategory(category?.icon || "wrench")} size={26} color={colors.heroIcon || "#E0B96A"} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroTitle} numberOfLines={2}>
                {category?.name || "Loading…"}
              </Text>
            </View>
          </View>
          {category?.description ? (
            <Text style={styles.heroDesc} numberOfLines={4}>
              {category.description}
            </Text>
          ) : category?.short_description ? (
            <Text style={styles.heroDesc} numberOfLines={3}>
              {category.short_description}
            </Text>
          ) : null}

          <View style={styles.heroPills}>
            <View style={styles.heroPill}>
              <Ionicons name="shield-checkmark" size={11} color={colors.heroIcon || "#E0B96A"} />
              <Text style={styles.heroPillText}>Insured & warranted</Text>
            </View>
            {startingKobo != null ? (
              <View style={[styles.heroPill, styles.heroPillGold]}>
                <Text style={styles.heroPillGoldText}>Starting at {formatNaira(startingKobo)}</Text>
              </View>
            ) : null}
            {subCount > 0 ? (
              <View style={styles.heroPill}>
                <Text style={styles.heroPillText}>{subCount} service{subCount === 1 ? "" : "s"}</Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* Body */}
        <View style={{ padding: 20 }}>
          {/* Search */}
          {subs.length > 0 ? (
            <View style={styles.searchWrap} testID="catalog-search-wrap">
              <Ionicons name="search" size={16} color={colors.textMuted} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={`Search ${category?.name || "services"}…`}
                placeholderTextColor={colors.textMuted}
                style={styles.searchInput}
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="search"
                testID="catalog-search-input"
              />
              {query.length > 0 ? (
                <TouchableOpacity onPress={() => setQuery("")} testID="catalog-search-clear" hitSlop={8}>
                  <Ionicons name="close-circle" size={16} color={colors.textMuted} />
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}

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
              <Text style={styles.emptySub}>Check back soon — we&apos;re adding more options here.</Text>
            </View>
          ) : filtered.length === 0 ? (
            <View style={styles.empty} testID="catalog-no-matches">
              <Ionicons name="search-outline" size={40} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>No matches</Text>
              <Text style={styles.emptySub}>Try a different keyword or clear the search.</Text>
              <TouchableOpacity onPress={() => setQuery("")} style={styles.emptyBtn}>
                <Text style={styles.emptyBtnText}>Clear search</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={{ gap: 12, marginTop: 4 }}>
              <Text style={styles.sectionLabel}>
                {query.trim() ? `${filtered.length} MATCH${filtered.length === 1 ? "" : "ES"}` : "ALL SERVICES"}
              </Text>
              {filtered.map((sub) => (
                <View key={sub.id} style={styles.card} testID={`sub-${sub.slug}`}>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => router.push({ pathname: "/(customer)/services/[slug]/[sub]", params: { slug: String(slug), sub: sub.slug } })}
                    style={styles.cardHead}
                  >
                    <View style={styles.cardIcon}>
                      <Ionicons name={iconForCategory(sub.icon || category?.icon || "wrench")} size={20} color={colors.primary} />
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={styles.cardTitle} numberOfLines={1}>{sub.name}</Text>
                      {sub.short_description ? (
                        <Text style={styles.cardSub} numberOfLines={2}>{sub.short_description}</Text>
                      ) : null}
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                  </TouchableOpacity>

                  <View style={styles.cardMeta}>
                    <View style={styles.metaPill}>
                      <Ionicons name="cash-outline" size={11} color={colors.primary} />
                      <Text style={styles.metaText}>{priceBand(sub)}</Text>
                    </View>
                    {sub.estimated_duration_min ? (
                      <View style={[styles.metaPill, styles.metaPillNeutral]}>
                        <Ionicons name="time-outline" size={11} color={colors.textDim} />
                        <Text style={[styles.metaText, { color: colors.textDim }]}>~{sub.estimated_duration_min}m</Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.cardFoot}>
                    <TouchableOpacity
                      testID={`sub-view-${sub.slug}`}
                      onPress={() => router.push({ pathname: "/(customer)/services/[slug]/[sub]", params: { slug: String(slug), sub: sub.slug } })}
                      style={styles.outlineBtn}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.outlineBtnText}>View details</Text>
                      <Ionicons name="chevron-forward" size={12} color={colors.text} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      testID={`sub-book-${sub.slug}`}
                      onPress={() => router.push({ pathname: "/(customer)/services/[slug]/[sub]", params: { slug: String(slug), sub: sub.slug } })}
                      style={styles.primaryBtn}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.primaryBtnText}>{sub.custom_quote ? "Get quote" : "Book Now"}</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function SkeletonList() {
  return (
    <View style={{ gap: 12, marginTop: 12 }}>
      <ActivityIndicator color={colors.primary} />
      {[0, 1, 2].map((i) => (
        <View key={i} style={[styles.card, { opacity: 0.4 }]}>
          <View style={styles.cardHead}>
            <View style={[styles.cardIcon, { backgroundColor: colors.borderSoft }]} />
            <View style={{ flex: 1, gap: 6 }}>
              <View style={{ height: 14, backgroundColor: colors.borderSoft, borderRadius: 6, width: "60%" }} />
              <View style={{ height: 11, backgroundColor: colors.borderSoft, borderRadius: 6, width: "85%" }} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

const NAVY = "#0F1B3D";

const styles = StyleSheet.create({
  header: {
    flexDirection: "row", alignItems: "center", paddingHorizontal: 14,
    paddingBottom: 12, gap: 10, backgroundColor: colors.bg,
    borderBottomWidth: 1, borderBottomColor: colors.borderSoft,
  },
  backBtn: { width: 36, height: 36, borderRadius: 100, justifyContent: "center", alignItems: "center", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft },
  headerTitle: { flex: 1, color: colors.text, fontSize: 16, fontWeight: "900", letterSpacing: -0.3, textAlign: "center" },

  breadcrumb: {
    flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 20,
    paddingVertical: 10, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.borderSoft, flexWrap: "wrap",
  },
  breadDim: { color: colors.textDim, fontSize: 11, fontWeight: "700" },
  breadCurrent: { color: colors.text, fontSize: 11, fontWeight: "900", flexShrink: 1 },

  // Hero — navy bg block with gold accents (parity with website CategoryLanding banner)
  hero: { backgroundColor: NAVY, paddingHorizontal: 22, paddingTop: 26, paddingBottom: 28 },
  heroEyebrowWrap: { flexDirection: "row", alignItems: "center", gap: 6 },
  heroDot: { width: 5, height: 5, borderRadius: 5, backgroundColor: "#E0B96A" },
  heroEyebrow: { color: "#E0B96A", fontSize: 10, fontWeight: "900", letterSpacing: 1.6 },
  heroTitleRow: { flexDirection: "row", gap: 14, alignItems: "center", marginTop: 10 },
  heroIconWrap: { width: 48, height: 48, borderRadius: 14, backgroundColor: "rgba(224,185,106,0.18)", justifyContent: "center", alignItems: "center" },
  heroTitle: { color: "#FFFFFF", fontSize: 26, fontWeight: "900", letterSpacing: -0.6, lineHeight: 30 },
  heroDesc: { color: "rgba(255,255,255,0.78)", fontSize: 14, lineHeight: 21, marginTop: 12 },
  heroPills: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 },
  heroPill: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 100, backgroundColor: "rgba(255,255,255,0.10)", borderWidth: 1, borderColor: "rgba(255,255,255,0.16)" },
  heroPillText: { color: "rgba(255,255,255,0.85)", fontSize: 11, fontWeight: "700" },
  heroPillGold: { backgroundColor: "rgba(224,185,106,0.18)", borderColor: "rgba(224,185,106,0.40)" },
  heroPillGoldText: { color: "#E0B96A", fontSize: 11, fontWeight: "900" },

  // Search
  searchWrap: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 100, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft, marginTop: 4, marginBottom: 16 },
  searchInput: { flex: 1, color: colors.text, fontSize: 14, paddingVertical: 0 },

  sectionLabel: { color: colors.textDim, fontSize: 10, fontWeight: "900", letterSpacing: 1.4, marginBottom: 4 },

  // Card
  card: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.borderSoft, overflow: "hidden" },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  cardIcon: { width: 40, height: 40, borderRadius: 10, backgroundColor: colors.primarySoft, justifyContent: "center", alignItems: "center" },
  cardTitle: { color: colors.text, fontWeight: "800", fontSize: 15 },
  cardSub: { color: colors.textDim, fontSize: 12, lineHeight: 16 },

  cardMeta: { flexDirection: "row", gap: 6, paddingHorizontal: 14, paddingBottom: 10, flexWrap: "wrap" },
  metaPill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 100, backgroundColor: colors.primarySoft },
  metaPillNeutral: { backgroundColor: colors.borderSoft },
  metaText: { color: colors.primary, fontSize: 11, fontWeight: "800" },

  cardFoot: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.borderSoft, backgroundColor: colors.bg },
  outlineBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 6, paddingHorizontal: 6 },
  outlineBtnText: { color: colors.text, fontSize: 12, fontWeight: "800" },
  primaryBtn: { marginLeft: "auto", paddingHorizontal: 16, paddingVertical: 9, borderRadius: 100, backgroundColor: colors.primary },
  primaryBtnText: { color: colors.onPrimary, fontSize: 12, fontWeight: "900", letterSpacing: 0.2 },

  empty: { padding: 40, alignItems: "center", gap: 8 },
  emptyTitle: { color: colors.text, fontSize: 15, fontWeight: "800", marginTop: 6 },
  emptySub: { color: colors.textDim, fontSize: 13, textAlign: "center", lineHeight: 18 },
  emptyBtn: { marginTop: 6, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 100, backgroundColor: colors.primarySoft },
  emptyBtnText: { color: colors.primary, fontSize: 12, fontWeight: "900" },
});

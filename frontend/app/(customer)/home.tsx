/**
 * Customer Home — Phase 1 Redesign (Uber/Bolt/Tesla-grade premium feel).
 *
 * Layout (top-down):
 *   1. Hero header — Greeting + customer name + profile avatar + notification
 *      bell + current location pill.
 *   2. Large search bar — "What service do you need today?"
 *   3. Six large category cards (catalog-driven from website Postgres).
 *      Each card: large icon, banner gradient, title, short description,
 *      starting price, arrow.
 *
 * Strict design rules:
 *   • No sub-services shown on Home. Tap → category landing (Home → Category
 *     → Sub-Service → Details → Booking).
 *   • Brand palette: navy, white, light grey, accent blue (see styles.).
 *   • Rounded cards, soft shadows, large touch targets (48px+), skeleton
 *     loading, pull-to-refresh.
 */
import { useEffect, useState, useCallback, useMemo } from "react";
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet,
  RefreshControl, Platform,
} from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { DEFAULT_LOCATION } from "@/src/api";
import { useAuth } from "@/src/context/AuthContext";
import { Catalog, type ServiceCategory } from "@/src/services/website";

/* ─── Brand tokens (Phase 1 redesign) ─────────────────────────────────── */
const T = {
  navy:    "#0A2540",
  navyDeep:"#061A30",
  accent:  "#3B82F6",
  white:   "#FFFFFF",
  ink50:   "#F8F9FB",
  ink100:  "#F1F4F8",
  ink200:  "#E2E6EC",
  ink400:  "#9AA4B0",
  ink500:  "#5C6B7A",
  ink700:  "#2B3B4A",
  ink900:  "#0F172A",
  amber:   "#F59E0B",
  emerald: "#10B981",
};

/** Per-category accent (banner tint) — used for the card hero gradient. */
const CATEGORY_TINT: Record<string, [string, string]> = {
  mobile_mechanic:  ["#0A2540", "#1E3A5F"],   // navy
  light_duty_tow:   ["#F59E0B", "#FBBF24"],   // amber
  heavy_duty_tow:   ["#D03A2D", "#E5564A"],   // ember
  tire_change:      ["#10B981", "#34D399"],   // emerald
  battery_service:  ["#0EA5E9", "#38BDF8"],   // sky
  car_rental_fleet: ["#8B5CF6", "#A78BFA"],   // violet
};

function iconForCatalog(slug: string, iconHint: string): keyof typeof Ionicons.glyphMap {
  const bySlug: Record<string, keyof typeof Ionicons.glyphMap> = {
    mobile_mechanic:  "construct",
    light_duty_tow:   "car-sport",
    heavy_duty_tow:   "bus",
    tire_change:      "disc",
    battery_service:  "battery-charging",
    car_rental_fleet: "key",
  };
  if (bySlug[slug]) return bySlug[slug];
  const byHint: Record<string, keyof typeof Ionicons.glyphMap> = {
    wrench: "construct",
    truck: "car-sport",
    circle: "disc",
    "battery-charging": "battery-charging",
    car: "car",
    key: "key",
  };
  return byHint[iconHint] || "construct";
}

function greetingWord() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function nairaFromKobo(k: number | null | undefined): string {
  if (!k && k !== 0) return "Quote";
  return `\u20A6${(k / 100).toLocaleString()}`;
}

/* ─── Category card with starting price (resolved from sub-services) ──── */
type CardData = ServiceCategory & { startingFromKobo: number | null };

export default function Home() {
  const router = useRouter();
  const { user } = useAuth();
  const [cards, setCards] = useState<CardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    try {
      const cats = await Catalog.categories();
      // For each category, fetch its sub-services so we can show "Starting at"
      // on the card. Best-effort — if a sub fetch fails, fall back to "Quote".
      const enriched = await Promise.all(
        cats.map(async (c) => {
          try {
            const r = await Catalog.category(c.slug);
            const subs = r.subservices || [];
            const prices = subs
              .filter((s) => !s.custom_quote)
              .map((s) => s.min_price_kobo ?? s.base_price_kobo)
              .filter((p): p is number => p != null);
            return { ...c, startingFromKobo: prices.length ? Math.min(...prices) : null };
          } catch {
            return { ...c, startingFromKobo: null };
          }
        }),
      );
      setCards(enriched);
    } catch {
      setCards([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const firstName = (user?.name || "Driver").split(" ")[0];
  const initials = (user?.name || "M").split(" ").map((s) => s[0]).slice(0, 2).join("").toUpperCase();

  const filteredCards = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return cards;
    return cards.filter((c) =>
      c.name.toLowerCase().includes(q) ||
      (c.short_description || "").toLowerCase().includes(q),
    );
  }, [query, cards]);

  const goCategory = (slug: string) =>
    router.push({ pathname: "/(customer)/services/[slug]", params: { slug } });

  return (
    <View style={{ flex: 1, backgroundColor: T.ink50 }} testID="customer-home">
      {/* 1. Hero header — greeting + avatar + notification + location */}
      <SafeAreaView edges={["top"]} style={styles.hero}>
        <View style={styles.heroTopRow}>
          <TouchableOpacity
            onPress={() => router.push("/(customer)/account")}
            style={styles.avatar}
            testID="open-profile"
            activeOpacity={0.7}
          >
            <Text style={styles.avatarText}>{initials}</Text>
          </TouchableOpacity>

          <View style={styles.locationPill}>
            <Ionicons name="location-outline" size={13} color={T.white} />
            <Text style={styles.locationText} numberOfLines={1}>
              {DEFAULT_LOCATION.address || "Lagos, NG"}
            </Text>
          </View>

          <TouchableOpacity
            onPress={() => router.push("/(customer)/notifications")}
            style={styles.bell}
            testID="open-notifications"
            activeOpacity={0.7}
          >
            <Ionicons name="notifications-outline" size={20} color={T.white} />
            <View style={styles.bellDot} />
          </TouchableOpacity>
        </View>

        <Text style={styles.greeting}>{greetingWord()},</Text>
        <Text style={styles.name}>{firstName}.</Text>

        {/* 2. Large search bar */}
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={18} color={T.ink500} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="What service do you need today?"
            placeholderTextColor={T.ink400}
            style={styles.searchInput}
            returnKeyType="search"
            testID="home-search"
          />
          {query ? (
            <TouchableOpacity onPress={() => setQuery("")} testID="home-search-clear">
              <Ionicons name="close-circle" size={18} color={T.ink400} />
            </TouchableOpacity>
          ) : null}
        </View>
      </SafeAreaView>

      <ScrollView
        contentContainerStyle={{ paddingBottom: 32, paddingTop: 18 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); load(); }}
            tintColor={T.navy}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>OUR SERVICES</Text>
          <Text style={styles.sectionSub}>{cards.length} categories</Text>
        </View>

        {/* 3. Six large category cards */}
        <View style={styles.cardsWrap}>
          {loading
            ? [0, 1, 2].map((i) => <SkeletonCard key={i} />)
            : filteredCards.length === 0
              ? <EmptyState query={query} />
              : filteredCards.map((c) => (
                  <CategoryCard key={c.slug} card={c} onPress={() => goCategory(c.slug)} />
                ))}
        </View>

        <View style={styles.trust}>
          <Ionicons name="shield-checkmark-outline" size={13} color={T.ink500} />
          <Text style={styles.trustText}>24/7 roadside · Verified providers · Insured payouts</Text>
        </View>
      </ScrollView>
    </View>
  );
}

/* ─── Card components ──────────────────────────────────────────────────── */
function CategoryCard({ card, onPress }: { card: CardData; onPress: () => void }) {
  const [c1, c2] = CATEGORY_TINT[card.slug] || [T.navy, T.navyDeep];
  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={onPress}
      testID={`category-card-${card.slug}`}
      style={styles.card}
    >
      {/* Banner half */}
      <View style={[styles.cardBanner, { backgroundColor: c1 }]}>
        <View style={[styles.bannerAccent, { backgroundColor: c2 }]} />
        <View style={styles.cardIconBubble}>
          <Ionicons name={iconForCatalog(card.slug, card.icon)} size={28} color={c1} />
        </View>
      </View>
      {/* Content */}
      <View style={styles.cardBody}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle} numberOfLines={1}>{card.name}</Text>
          {card.short_description ? (
            <Text style={styles.cardDesc} numberOfLines={2}>{card.short_description}</Text>
          ) : null}
          <View style={styles.cardMetaRow}>
            <View style={styles.priceChip}>
              <Text style={styles.priceChipLabel}>FROM</Text>
              <Text style={styles.priceChipValue}>{nairaFromKobo(card.startingFromKobo)}</Text>
            </View>
          </View>
        </View>
        <View style={styles.arrowCircle}>
          <Ionicons name="arrow-forward" size={18} color={T.navy} />
        </View>
      </View>
    </TouchableOpacity>
  );
}

function SkeletonCard() {
  return (
    <View style={[styles.card, { opacity: 0.55 }]}>
      <View style={[styles.cardBanner, { backgroundColor: T.ink200 }]} />
      <View style={styles.cardBody}>
        <View style={{ flex: 1, gap: 8 }}>
          <View style={{ height: 16, backgroundColor: T.ink200, borderRadius: 6, width: "55%" }} />
          <View style={{ height: 12, backgroundColor: T.ink200, borderRadius: 6, width: "85%" }} />
          <View style={{ height: 22, backgroundColor: T.ink200, borderRadius: 6, width: 88, marginTop: 4 }} />
        </View>
        <View style={styles.arrowCircle} />
      </View>
    </View>
  );
}

function EmptyState({ query }: { query: string }) {
  return (
    <View style={styles.empty}>
      <Ionicons name={query ? "search-outline" : "cloud-offline-outline"} size={42} color={T.ink400} />
      <Text style={styles.emptyTitle}>{query ? "No matches" : "Catalog unavailable"}</Text>
      <Text style={styles.emptySub}>
        {query
          ? "Try a different search term."
          : "Pull down to refresh — we'll reconnect to the catalog as soon as the network is back."}
      </Text>
    </View>
  );
}

/* ─── Styles ───────────────────────────────────────────────────────────── */
const styles = StyleSheet.create({
  hero: { backgroundColor: T.navy, paddingHorizontal: 20, paddingBottom: 22 },
  heroTopRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 6 },
  avatar: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center", justifyContent: "center",
  },
  avatarText: { color: T.white, fontSize: 13, fontWeight: "900", letterSpacing: 0.4 },
  locationPill: {
    flex: 1, flexDirection: "row", alignItems: "center", gap: 5,
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 100,
    backgroundColor: "rgba(255,255,255,0.10)",
  },
  locationText: { flex: 1, color: T.white, fontSize: 12, fontWeight: "600" },
  bell: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center", justifyContent: "center",
  },
  bellDot: {
    position: "absolute", top: 9, right: 10, width: 8, height: 8, borderRadius: 4,
    backgroundColor: T.amber, borderWidth: 1.5, borderColor: T.navy,
  },

  greeting: { color: "rgba(255,255,255,0.78)", fontSize: 14, marginTop: 18, fontWeight: "500" },
  name: { color: T.white, fontSize: 28, fontWeight: "900", letterSpacing: -0.8, marginTop: 1 },

  searchWrap: {
    flexDirection: "row", alignItems: "center", gap: 10,
    backgroundColor: T.white, borderRadius: 14, paddingHorizontal: 14, height: 50, marginTop: 18,
    ...Platform.select({
      ios: { shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
      android: { elevation: 4 },
      default: {},
    }),
  },
  searchInput: { flex: 1, color: T.ink700, fontSize: 14, paddingVertical: 0 },

  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", paddingHorizontal: 20, marginBottom: 14 },
  sectionTitle: { color: T.ink500, fontSize: 11, fontWeight: "900", letterSpacing: 1.6 },
  sectionSub: { color: T.ink500, fontSize: 11, fontWeight: "700" },

  cardsWrap: { paddingHorizontal: 16, gap: 14 },
  card: {
    backgroundColor: T.white, borderRadius: 18, overflow: "hidden",
    borderWidth: 1, borderColor: T.ink200,
    ...Platform.select({
      ios: { shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
      android: { elevation: 2 },
      default: {},
    }),
  },
  cardBanner: { height: 86, position: "relative", justifyContent: "center", paddingHorizontal: 18 },
  bannerAccent: {
    position: "absolute", right: -30, top: -30, width: 140, height: 140, borderRadius: 80, opacity: 0.55,
  },
  cardIconBubble: {
    width: 46, height: 46, borderRadius: 14, backgroundColor: T.white,
    alignItems: "center", justifyContent: "center",
  },
  cardBody: { flexDirection: "row", padding: 16, gap: 12, alignItems: "center" },
  cardTitle: { color: T.ink900, fontSize: 17, fontWeight: "900", letterSpacing: -0.3 },
  cardDesc: { color: T.ink500, fontSize: 12.5, marginTop: 3, lineHeight: 17 },
  cardMetaRow: { flexDirection: "row", marginTop: 10 },
  priceChip: {
    flexDirection: "row", alignItems: "baseline", gap: 6,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8,
    backgroundColor: T.ink100,
  },
  priceChipLabel: { color: T.ink500, fontSize: 9, fontWeight: "900", letterSpacing: 1 },
  priceChipValue: { color: T.navy, fontSize: 13, fontWeight: "900" },
  arrowCircle: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: T.ink100,
    alignItems: "center", justifyContent: "center",
  },

  empty: { alignItems: "center", paddingVertical: 38, paddingHorizontal: 28, gap: 8 },
  emptyTitle: { color: T.ink900, fontSize: 15, fontWeight: "800" },
  emptySub: { color: T.ink500, fontSize: 12, textAlign: "center", lineHeight: 17 },

  trust: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6, marginTop: 22, paddingHorizontal: 20 },
  trustText: { color: T.ink500, fontSize: 11, letterSpacing: 0.3 },
});

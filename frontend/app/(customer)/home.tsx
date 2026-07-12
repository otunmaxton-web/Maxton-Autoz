/**
 * Customer Home — Phase 1 (rev 2): Uber-style premium navy + white redesign.
 *
 * Visual contract:
 *   • Hero: large navy block with bold greeting, customer name, location pill,
 *     profile avatar, notification bell. Big typography, lots of negative
 *     space. No accent color other than white text & subtle blue dots.
 *   • Search bar floating over the hero base.
 *   • Active booking strip (only if user has a live booking).
 *   • Promotions banner (Maxton Premium).
 *   • Vehicle health card (only if user has a primary vehicle).
 *   • 6 large category cards with real automotive banner PHOTOS, navy
 *     gradient overlay, white text overlaid on the banner, "FROM ₦X" pill.
 *
 * Strict design rules (per spec):
 *   • Brand: NAVY (#0A2540) + WHITE only. Subtle ink-grey for body. No
 *     amber/emerald/violet category tints.
 *   • Rounded 18px cards, soft shadows, 48px+ touch targets.
 *   • Skeleton loading, pull-to-refresh, image caching.
 *   • Catalog-driven — zero hardcoded service data.
 */
import { useEffect, useState, useCallback, useMemo } from "react";
import {
  View, Text, TouchableOpacity, ScrollView, StyleSheet,
  RefreshControl, Platform, Image, ImageBackground, Alert,
} from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { DEFAULT_LOCATION } from "@/src/api";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { Catalog, type ServiceCategory, Bookings as WebBookings, Vehicles as WebVehicles, isComingSoon } from "@/src/services/website";
import { SkelLine, SkelBox, SkelGroup } from "@/src/components/Skeleton";

/* ─── Brand tokens (NAVY + WHITE only) ─────────────────────────────────── */
/**
 * Design tokens for the customer home screen.
 *
 * `LIGHT_T` is the original navy-and-white premium palette. `DARK_T` is a
 * Cowrywise-style dark theme (pure black canvas, near-white text, subtle
 * elevated cards) added in the Session B follow-ups to satisfy the "dark
 * mode should look like this reference" ask. The active set is picked at
 * render time via `useTheme()` and memoized so StyleSheet doesn't recreate
 * on every render.
 */
const LIGHT_T = {
  navy:    "#0A2540",
  navyDeep:"#061A30",
  white:   "#FFFFFF",
  ink50:   "#F7F8FA",
  ink100:  "#EEF1F4",
  ink200:  "#E1E5EB",
  ink400:  "#9AA4B0",
  ink500:  "#5C6B7A",
  ink700:  "#2B3B4A",
  ink900:  "#0F172A",
};

const DARK_T = {
  navy:    "#0A0F1A", // deep navy header
  navyDeep:"#000000",
  white:   "#F5F5F7",  // near-white text (used where the light theme uses white)
  ink50:   "#000000",  // pure black canvas
  ink100:  "#111116",  // card surfaces
  ink200:  "#1F1F27",  // card borders / dividers
  ink400:  "#5A5A63",  // muted meta text
  ink500:  "#8E8E93",  // secondary text
  ink700:  "#C7C7CC",  // secondary heading
  ink900:  "#F5F5F7",  // near-white headings
};

const T_STATIC = LIGHT_T;
// The bulk of the customer-home styles were designed against the light
// (navy + white) palette. We keep them intact and only patch the JSX root
// + key text colors dynamically when dark mode is active — this is the
// minimum-surface change that satisfies the "make dark mode look like the
// reference" ask without a full T→colors migration.
function useCustomerTokens() {
  const theme = useTheme();
  return theme.resolvedDark ? DARK_T : LIGHT_T;
}
const T = T_STATIC;

/** Per-category banner photo. Each URL is a real automotive photograph
 *  curated to match the category context. The website's `image_url` from
 *  Postgres still takes priority (so admin uploads in CMS override these),
 *  but these are the sensible defaults when the DB doesn't yet have an
 *  image for that category. */
const CATEGORY_BANNER: Record<string, string> = {
  // Mechanic working on a car engine — close-up of hands on engine block
  mobile_mechanic:
    "https://images.unsplash.com/photo-1615906655593-ad0386982a0f?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NTY2Nzd8MHwxfHNlYXJjaHwxfHxtZWNoYW5pYyUyMGVuZ2luZXxlbnwwfHx8fDE3ODI3OTk3ODF8MA&ixlib=rb-4.1.0&q=85",
  // Flatbed tow truck loading a sedan at dusk
  light_duty_tow:
    "https://images.unsplash.com/photo-1730514785075-b065c757b653?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NTY2Nzd8MHwxfHNlYXJjaHwzfHx0b3clMjB0cnVja3xlbnwwfHx8fDE3ODI3OTk3ODF8MA&ixlib=rb-4.1.0&q=85",
  // Heavy duty wrecker recovering a commercial truck
  heavy_duty_tow:
    "https://images.pexels.com/photos/17429097/pexels-photo-17429097.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
  // Close-up of a premium tire on a car
  tire_change:
    "https://images.unsplash.com/photo-1444947295498-07f60c19a4ff?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjAzMzl8MHwxfHNlYXJjaHwzfHxjYXIlMjB0aXJlfGVufDB8fHx8MTc4Mjc5OTc4MXww&ixlib=rb-4.1.0&q=85",
  // Professional shot of a car battery / battery installation
  battery_service:
    "https://images.pexels.com/photos/32282232/pexels-photo-32282232.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
  // Lineup of premium rental sedans / SUVs
  car_rental_fleet:
    "https://images.pexels.com/photos/17081564/pexels-photo-17081564.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
};

function iconForCatalog(slug: string): keyof typeof Ionicons.glyphMap {
  const m: Record<string, keyof typeof Ionicons.glyphMap> = {
    mobile_mechanic:  "construct",
    light_duty_tow:   "car-sport",
    heavy_duty_tow:   "bus",
    tire_change:      "disc",
    battery_service:  "battery-charging",
    car_rental_fleet: "key",
  };
  return m[slug] || "construct";
}

function greetingWord() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function nairaFromKobo(k: number | null | undefined): string {
  if (!k && k !== 0) return "Quote";
  return `\u20A6${(k / 100).toLocaleString()}`;
}

type CardData = ServiceCategory & { startingFromKobo: number | null };
type ActiveBooking = { booking_id: string; service_name?: string; service_id: string; status: string; provider_name?: string };
type PrimaryVehicle = { vehicle_id: string; year: number; make: string; model: string; plate: string };

export default function Home() {
  const router = useRouter();
  const { user } = useAuth();
  const themed = useCustomerTokens();
  const styles = useMemo(() => makeStyles(themed), [themed]);
  const [cards, setCards] = useState<CardData[]>([]);
  const [active, setActive] = useState<ActiveBooking | null>(null);
  const [vehicle, setVehicle] = useState<PrimaryVehicle | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  // Static query — no longer filtered on-screen because search now routes
  // to the AI Assistant. Kept as `""` so the existing filter logic below
  // remains a no-op without further refactor.
  const query = "";

  const load = useCallback(async () => {
    try {
      // Netlify Postgres is the single source of truth — bookings, vehicles
      // and the service catalog all come from the same database the pro
      // dispatch + admin console read.
      const [cats, netBookings, netVehicles] = await Promise.all([
        Catalog.categories().catch(() => [] as ServiceCategory[]),
        WebBookings.mine().catch(() => []),
        WebVehicles.list().catch(() => []),
      ]);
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

      const live = netBookings.find((bk: any) => !["completed", "cancelled"].includes(bk.status)) || null;
      setActive(live ? { booking_id: live.id, status: live.status, service_id: live.service, created_at: live.created_at } : null);

      const vehList: any[] = netVehicles.map((v: any) => ({
        vehicle_id: v.id, make: v.make, model: v.model,
        year: parseInt(v.year, 10) || v.year, color: v.color || "", plate: v.plate,
      }));
      setVehicle(vehList[0] || null);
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

  const goCategory = (slug: string) => {
    if (isComingSoon(slug)) {
      const msg = "This service will be available in a future release.";
      if (Platform.OS === "web") window.alert(`Coming soon\n\n${msg}`);
      else Alert.alert("Coming soon", msg);
      return;
    }
    router.push({ pathname: "/(customer)/services/[slug]", params: { slug } });
  };

  return (
    <View style={{ flex: 1, backgroundColor: themed.ink50 }} testID="customer-home">
      <ScrollView
        contentContainerStyle={{ paddingBottom: 36 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); load(); }}
            tintColor={themed.white}
          />
        }
        showsVerticalScrollIndicator={false}
        stickyHeaderIndices={[]}
      >
        {/* ── 1. Premium Uber-style hero ───────────────────────────────── */}
        <SafeAreaView edges={["top"]} style={styles.hero}>
          <View style={styles.heroTopRow}>
            <TouchableOpacity
              onPress={() => router.push("/(customer)/account")}
              style={styles.avatar}
              activeOpacity={0.7}
              testID="open-profile"
              accessibilityRole="button"
              accessibilityLabel="Open your profile"
            >
              <Text style={styles.avatarText}>{initials}</Text>
            </TouchableOpacity>

            <View style={styles.locationPill}>
              <Ionicons name="location-outline" size={13} color={T.white} />
              <Text style={styles.locationText} numberOfLines={1}>
                {DEFAULT_LOCATION.address || "Lagos, Nigeria"}
              </Text>
              <Ionicons name="chevron-down" size={12} color="rgba(255,255,255,0.7)" />
            </View>

            <TouchableOpacity
              onPress={() => router.push("/(customer)/notifications")}
              style={styles.bell}
              activeOpacity={0.7}
              testID="open-notifications"
              accessibilityRole="button"
              accessibilityLabel="Notifications"
              accessibilityHint="View your latest alerts"
            >
              <Ionicons name="notifications-outline" size={20} color={T.white} />
              <View style={styles.bellDot} />
            </TouchableOpacity>
          </View>

          <Text style={styles.greeting}>{greetingWord()},</Text>
          <Text style={styles.name}>{firstName}.</Text>
          <Text style={styles.heroSub}>What can we fix for you today?</Text>

          {/* Compact search → routes to AI Assistant (tap-to-launch shortcut). */}
          <TouchableOpacity
            onPress={() => router.push("/(customer)/diagnose")}
            activeOpacity={0.85}
            style={styles.searchWrap}
            testID="home-search"
            accessibilityRole="search"
            accessibilityLabel="Ask the AI assistant"
            accessibilityHint="Opens the AI Assistant to describe what you need"
          >
            <Ionicons name="sparkles" size={15} color={T.navy} />
            <Text style={styles.searchPlaceholder} numberOfLines={1}>Ask the AI assistant…</Text>
            <View style={styles.searchArrow}>
              <Ionicons name="arrow-forward" size={13} color={T.white} />
            </View>
          </TouchableOpacity>
        </SafeAreaView>

        {/* ── 2. Active booking strip (display-only; tracking removed) ─── */}
        {active && (
          <View
            style={styles.activeStrip}
            testID="active-tracking"
            accessibilityRole="summary"
            accessibilityLabel={`Live booking: ${active.service_name || "Service in progress"}`}
          >
            <View style={styles.activeIcon}>
              <Ionicons name="navigate" size={18} color={T.navy} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.activeTitle} numberOfLines={1}>
                {active.service_name || "Service in progress"}
              </Text>
              <Text style={styles.activeSub} numberOfLines={1}>
                <Text style={{ fontWeight: "800" }}>{active.status.replace(/_/g, " ").toUpperCase()}</Text>
                {active.provider_name ? ` · ${active.provider_name}` : ""}
              </Text>
            </View>
            <View style={styles.livePill}><Text style={styles.livePillText}>LIVE</Text></View>
          </View>
        )}

        {/* ── 3. Vehicle health quick-glance ───────────────────────────── */}
        {vehicle && (
          <View style={styles.vehicleCard}>
            <View style={styles.vehicleIcon}>
              <Ionicons name="car-sport" size={20} color={T.navy} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.vehicleLabel}>YOUR VEHICLE</Text>
              <Text style={styles.vehicleTitle} numberOfLines={1}>
                {vehicle.year} {vehicle.make} {vehicle.model}
              </Text>
              <Text style={styles.vehiclePlate}>{vehicle.plate}</Text>
            </View>
            <TouchableOpacity
              onPress={() => router.push("/(customer)/vehicles")}
              style={styles.vehicleAction}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Manage your vehicles"
            >
              <Text style={styles.vehicleActionText}>Manage</Text>
              <Ionicons name="chevron-forward" size={14} color={T.navy} />
            </TouchableOpacity>
          </View>
        )}

        {/* ── 4. Services section ──────────────────────────────────────── */}
        <View style={styles.sectionHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionEyebrow}>OUR SERVICES</Text>
            <Text style={styles.sectionTitle}>Pick what you need.</Text>
          </View>
          <Text style={styles.sectionCount}>{cards.length}</Text>
        </View>

        <View style={styles.cardsWrap}>
          {loading
            ? (
              <SkelGroup>
                {[0, 1, 2].map((i) => <SkeletonCard key={i} styles={styles} />)}
              </SkelGroup>
            )
            : filteredCards.length === 0
              ? <EmptyState query={query} styles={styles} T={themed} />
              : filteredCards.map((c) => (
                  <CategoryCard key={c.slug} card={c} onPress={() => goCategory(c.slug)} styles={styles} T={themed} />
                ))}
        </View>

        {/* ── 5. Maxton Premium promo banner ───────────────────────────── */}
        <View style={styles.promoOuter}>
          <View style={styles.promoCard}>
            <View style={styles.promoTagRow}>
              <View style={styles.promoStar}><Ionicons name="star" size={11} color={T.navy} /></View>
              <Text style={styles.promoTag}>MAXTON PREMIUM</Text>
            </View>
            <Text style={styles.promoTitle}>Unlimited rescues. Priority dispatch.</Text>
            <Text style={styles.promoSub}>20% off all services · 24/7 concierge</Text>
            <View style={styles.promoBtn}>
              <Text style={styles.promoBtnText}>Upgrade for ₦4,999/mo</Text>
              <Ionicons name="arrow-forward" size={14} color={T.white} />
            </View>
          </View>
        </View>

        <View style={styles.trust}>
          <Ionicons name="shield-checkmark-outline" size={13} color={T.ink500} />
          <Text style={styles.trustText}>24/7 roadside · Verified providers · Insured payouts</Text>
        </View>
      </ScrollView>
    </View>
  );
}

/* ─── Category card with photo banner ──────────────────────────────────── */
function CategoryCard({ card, onPress, styles, T }: { card: CardData; onPress: () => void; styles: ReturnType<typeof makeStyles>; T: typeof LIGHT_T }) {
  // Mirror the website (Services.tsx): prefer the DB `image_url` so an
  // admin who uploads an image via CMS sees it on mobile immediately.
  // Fallback chain: image_url → CATEGORY_BANNER (legacy) → navy gradient.
  const apiImage = (card as ServiceCategory & { image_url?: string }).image_url || "";
  const banner = apiImage.trim() || CATEGORY_BANNER[card.slug] || "";
  const comingSoon = isComingSoon(card.slug);
  const a11yLabel = comingSoon ? `${card.name}. Coming soon` : `${card.name}. Starting at ${nairaFromKobo(card.startingFromKobo)}`;
  return (
    <TouchableOpacity
      activeOpacity={0.88}
      onPress={onPress}
      testID={`category-card-${card.slug}`}
      style={styles.card}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      accessibilityHint={`Opens ${card.name} services`}
    >
      {banner ? (
        <ImageBackground source={{ uri: banner }} style={styles.cardBanner} imageStyle={styles.cardBannerImg}>
          <View style={styles.cardBannerOverlay} />
          <View style={styles.cardIconBubble}>
            <Ionicons name={iconForCatalog(card.slug)} size={22} color={T.navy} />
          </View>
          <Text style={styles.cardBannerTitle}>{card.name}</Text>
        </ImageBackground>
      ) : (
        // Navy radial-gradient placeholder — exactly mirrors the website
        // (Services.tsx → `bg-gradient-to-br from-navy to-navy/80` +
        // gold radial accent).
        <View style={[styles.cardBanner, styles.cardBannerNavy]}>
          <View style={styles.cardBannerGoldRadial} />
          <View style={styles.cardIconBubble}>
            <Ionicons name={iconForCatalog(card.slug)} size={22} color={T.navy} />
          </View>
          <Text style={styles.cardBannerTitle}>{card.name}</Text>
        </View>
      )}
      <View style={styles.cardBody}>
        <View style={{ flex: 1 }}>
          {card.short_description ? (
            <Text style={styles.cardDesc} numberOfLines={2}>{card.short_description}</Text>
          ) : null}
          {comingSoon ? (
            <View style={styles.priceRow}>
              <View style={{ backgroundColor: "rgba(245,158,11,0.15)", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
                <Text style={{ color: "#B45309", fontSize: 10, fontWeight: "900", letterSpacing: 1 }}>COMING SOON</Text>
              </View>
            </View>
          ) : (
            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>Starting at</Text>
              <Text style={styles.priceValue}>{nairaFromKobo(card.startingFromKobo)}</Text>
            </View>
          )}
        </View>
        <View style={[styles.arrowCircle, comingSoon && { opacity: 0.35 }]}>
          <Ionicons name={comingSoon ? "time-outline" : "arrow-forward"} size={18} color={T.white} />
        </View>
      </View>
    </TouchableOpacity>
  );
}

function SkeletonCard({ styles }: { styles: ReturnType<typeof makeStyles> }) {
  return (
    <View style={styles.card} testID="home-skeleton-card">
      <SkelBox w="100%" h={120} br={0} style={{ borderTopLeftRadius: 18, borderTopRightRadius: 18 }} />
      <View style={styles.cardBody}>
        <View style={{ flex: 1, gap: 8 }}>
          <SkelLine w="85%" h={12} />
          <SkelLine w={120} h={22} mt={4} />
        </View>
        <SkelBox w={40} h={40} br={20} />
      </View>
    </View>
  );
}

function EmptyState({ query, styles, T }: { query: string; styles: ReturnType<typeof makeStyles>; T: typeof LIGHT_T }) {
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
const makeStyles = (T: typeof LIGHT_T) => StyleSheet.create({
  /* Hero */
  hero: {
    backgroundColor: T.navy, paddingHorizontal: 20, paddingBottom: 30,
    borderBottomLeftRadius: 28, borderBottomRightRadius: 28,
  },
  heroTopRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 6 },
  avatar: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center", justifyContent: "center",
  },
  avatarText: { color: T.white, fontSize: 13, fontWeight: "900", letterSpacing: 0.4 },
  locationPill: {
    flex: 1, flexDirection: "row", alignItems: "center", gap: 6,
    paddingHorizontal: 14, paddingVertical: 9, borderRadius: 100,
    backgroundColor: "rgba(255,255,255,0.10)",
  },
  locationText: { flex: 1, color: T.white, fontSize: 12.5, fontWeight: "600" },
  bell: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center", justifyContent: "center",
  },
  bellDot: {
    position: "absolute", top: 9, right: 11, width: 9, height: 9, borderRadius: 5,
    backgroundColor: T.white, borderWidth: 2, borderColor: T.navy,
  },
  greeting: { color: "rgba(255,255,255,0.74)", fontSize: 16, marginTop: 24, fontWeight: "500" },
  name: { color: T.white, fontSize: 38, fontWeight: "900", letterSpacing: -1.4, marginTop: 2 },
  heroSub: { color: "rgba(255,255,255,0.74)", fontSize: 14, marginTop: 6, fontWeight: "500" },
  searchWrap: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: T.white, borderRadius: 100,
    paddingLeft: 14, paddingRight: 5, height: 38,
    alignSelf: "flex-start", marginTop: 20, minWidth: 220, maxWidth: "92%",
    ...Platform.select({
      ios: { shadowColor: "#000", shadowOpacity: 0.10, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
      android: { elevation: 4 },
      default: {},
    }),
  },
  searchPlaceholder: { flex: 1, color: T.ink500, fontSize: 12.5, fontWeight: "600" },
  searchArrow: {
    width: 28, height: 28, borderRadius: 14, backgroundColor: T.navy,
    alignItems: "center", justifyContent: "center",
  },

  /* Active booking strip */
  activeStrip: {
    flexDirection: "row", alignItems: "center", gap: 12,
    marginTop: 18, marginHorizontal: 16, padding: 14,
    borderRadius: 16, backgroundColor: T.white, borderWidth: 1, borderColor: T.ink200,
    ...Platform.select({
      ios: { shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
      android: { elevation: 1 },
      default: {},
    }),
  },
  activeIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: T.ink100, alignItems: "center", justifyContent: "center" },
  activeTitle: { color: T.navy, fontSize: 14, fontWeight: "900" },
  activeSub: { color: T.ink500, fontSize: 11, marginTop: 2 },
  livePill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 100, backgroundColor: T.navy },
  livePillText: { color: T.white, fontSize: 9, fontWeight: "900", letterSpacing: 1.2 },

  /* Vehicle card */
  vehicleCard: {
    flexDirection: "row", alignItems: "center", gap: 12,
    marginTop: 14, marginHorizontal: 16, padding: 14,
    borderRadius: 16, backgroundColor: T.white, borderWidth: 1, borderColor: T.ink200,
  },
  vehicleIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: T.ink100, alignItems: "center", justifyContent: "center" },
  vehicleLabel: { color: T.ink500, fontSize: 9, fontWeight: "900", letterSpacing: 1.4 },
  vehicleTitle: { color: T.navy, fontSize: 14, fontWeight: "900", marginTop: 2 },
  vehiclePlate: { color: T.ink500, fontSize: 11, marginTop: 1, letterSpacing: 0.5 },
  vehicleAction: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 100, backgroundColor: T.ink100 },
  vehicleActionText: { color: T.navy, fontSize: 11, fontWeight: "900" },

  /* Section header */
  sectionHeader: { flexDirection: "row", alignItems: "flex-end", paddingHorizontal: 20, marginTop: 26, marginBottom: 16, gap: 12 },
  sectionEyebrow: { color: T.ink500, fontSize: 10.5, fontWeight: "900", letterSpacing: 1.6 },
  sectionTitle: { color: T.ink900, fontSize: 22, fontWeight: "900", letterSpacing: -0.6, marginTop: 4 },
  sectionCount: {
    backgroundColor: T.navy, color: T.white, fontSize: 11, fontWeight: "900",
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100, overflow: "hidden",
  },

  /* Category cards */
  cardsWrap: { paddingHorizontal: 16, gap: 14 },
  card: {
    backgroundColor: T.white, borderRadius: 18, overflow: "hidden",
    borderWidth: 1, borderColor: T.ink200,
    ...Platform.select({
      ios: { shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
      android: { elevation: 3 },
      default: {},
    }),
  },
  cardBanner: { height: 148, justifyContent: "flex-end", padding: 16, overflow: "hidden" },
  cardBannerImg: { resizeMode: "cover" },
  cardBannerOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(10,37,64,0.55)",
  },
  // Navy gradient placeholder (matches website Services.tsx when image_url is empty)
  cardBannerNavy: { backgroundColor: T.navy, position: "relative" },
  cardBannerGoldRadial: {
    position: "absolute", top: -40, right: -40, width: 220, height: 220, borderRadius: 110,
    backgroundColor: "rgba(224,185,106,0.18)",
  },
  cardIconBubble: {
    position: "absolute", top: 14, right: 14,
    width: 40, height: 40, borderRadius: 12, backgroundColor: T.white,
    alignItems: "center", justifyContent: "center",
  },
  cardBannerTitle: { color: T.white, fontSize: 22, fontWeight: "900", letterSpacing: -0.5 },

  cardBody: { flexDirection: "row", padding: 16, gap: 14, alignItems: "center" },
  cardDesc: { color: T.ink500, fontSize: 13, lineHeight: 18 },
  priceRow: { flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: 8 },
  priceLabel: { color: T.ink500, fontSize: 11, fontWeight: "700" },
  priceValue: { color: T.navy, fontSize: 16, fontWeight: "900" },
  arrowCircle: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: T.navy,
    alignItems: "center", justifyContent: "center",
  },

  /* Empty */
  empty: { alignItems: "center", paddingVertical: 38, paddingHorizontal: 28, gap: 8 },
  emptyTitle: { color: T.ink900, fontSize: 15, fontWeight: "800" },
  emptySub: { color: T.ink500, fontSize: 12, textAlign: "center", lineHeight: 17 },

  /* Promo */
  promoOuter: { paddingHorizontal: 16, marginTop: 28 },
  promoCard: {
    backgroundColor: T.navy, borderRadius: 18, padding: 22, gap: 8,
    ...Platform.select({
      ios: { shadowColor: "#000", shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
      android: { elevation: 4 },
      default: {},
    }),
  },
  promoTagRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  promoStar: { width: 18, height: 18, borderRadius: 9, backgroundColor: T.white, alignItems: "center", justifyContent: "center" },
  promoTag: { color: T.white, fontSize: 10, fontWeight: "900", letterSpacing: 1.6 },
  promoTitle: { color: T.white, fontSize: 19, fontWeight: "900", letterSpacing: -0.4, marginTop: 4 },
  promoSub: { color: "rgba(255,255,255,0.74)", fontSize: 13 },
  promoBtn: {
    flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12,
    alignSelf: "flex-start", paddingHorizontal: 16, paddingVertical: 10,
    borderRadius: 100, backgroundColor: "rgba(255,255,255,0.16)",
  },
  promoBtnText: { color: T.white, fontSize: 13, fontWeight: "900" },

  trust: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6, marginTop: 24, paddingHorizontal: 20 },
  trustText: { color: T.ink500, fontSize: 11, letterSpacing: 0.3 },
});

// Silence unused import warning if Image gets tree-shaken in the future.
void Image;
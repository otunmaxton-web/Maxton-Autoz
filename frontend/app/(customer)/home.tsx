import { useEffect, useState, useCallback, useMemo } from "react";
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, RefreshControl, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { api, colors, formatPrice, DEFAULT_LOCATION } from "@/src/api";
import { useAuth } from "@/src/context/AuthContext";
import { Catalog, type ServiceCategory } from "@/src/services/website";

type Booking = { booking_id: string; service_id: string; service_name?: string; status: string; price?: number; created_at?: string; provider_name?: string };
type Vehicle = { vehicle_id: string; year: number; make: string; model: string; plate: string; color: string };

/**
 * Maps the website catalog `icon` strings to Ionicons names. Keeps the icon
 * set tight even when admins add new categories with unknown values.
 */
function iconForCatalog(name: string): keyof typeof Ionicons.glyphMap {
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

function greetingWord() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

/**
 * Quick rescue shortcuts on the home screen. Per the navigation contract
 * (Home → Category → Sub-Service → Detail → Booking) these tiles route to
 * the relevant CATEGORY LANDING, not directly to a booking. The category
 * page surfaces the sub-services where the customer picks one to actually
 * book — keeping a clean "category cards on home, only sub-services bookable"
 * hierarchy.
 *
 * Each tile's `slug` matches a top-level category slug in the website
 * catalog (parent_slug IS NULL). The legacy FastAPI ID is kept as a fallback
 * label only.
 */
const QUICK_ACTIONS: { slug: string; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { slug: "light_duty_tow", label: "Tow", icon: "car-sport-outline" },
  { slug: "battery_service", label: "Battery", icon: "battery-charging-outline" },
  { slug: "tire_change", label: "Tire", icon: "disc-outline" },
  { slug: "mobile_mechanic", label: "Mechanic", icon: "construct-outline" },
];

export default function Home() {
  const router = useRouter();
  const { user } = useAuth();
  const [webCategories, setWebCategories] = useState<ServiceCategory[]>([]);
  const [providers, setProviders] = useState<any[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    try {
      // Website catalog (Phase 5B canonical source) + FastAPI legacy for
      // Phase 5B catalog parity: the website catalog (Postgres) is the single
      // source of truth for services. The mobile no longer pulls from the
      // legacy FastAPI /services endpoint. Bookings/providers/vehicles are
      // kept on FastAPI for now (dispatch + tracking).
      const [cats, p, b, v] = await Promise.all([
        Catalog.categories().catch(() => [] as ServiceCategory[]),
        api.get(`/providers/nearby?lat=${DEFAULT_LOCATION.lat}&lng=${DEFAULT_LOCATION.lng}`),
        api.get("/bookings").catch(() => ({ data: { bookings: [] } })),
        api.get("/vehicles").catch(() => ({ data: { vehicles: [] } })),
      ]);
      setWebCategories(cats);
      setProviders(p.data.providers);
      setBookings(b.data.bookings || []);
      setVehicles(v.data.vehicles || []);
    } catch {}
    setLoading(false); setRefreshing(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const firstName = (user?.name || "Driver").split(" ")[0];
  const primaryVehicle = vehicles[0];
  const activeBooking = useMemo(() => bookings.find(b => !["completed", "cancelled"].includes(b.status)), [bookings]);
  const recentActivity = useMemo(() => bookings.slice(0, 4), [bookings]);
  // Phase 5B parity: rental section reads from the website catalog (Postgres)
  // so adding a new rental sub-service in Admin → Services immediately appears
  // here. No more legacy FastAPI carRental lookup.
  const rentalCategory = useMemo(
    () => webCategories.find((c) => c.slug === "car_rental_fleet") || null,
    [webCategories],
  );
  const [rentalSubs, setRentalSubs] = useState<{ id: string; slug: string; name: string; price: number }[]>([]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!rentalCategory) { setRentalSubs([]); return; }
      try {
        const r = await Catalog.category(rentalCategory.slug);
        if (!cancelled) {
          setRentalSubs(
            (r.subservices || []).slice(0, 4).map((s) => ({
              id: s.id,
              slug: s.slug,
              name: s.name,
              // Use min/base price (kobo) → naira (formatPrice expects kobo).
              price: s.base_price_kobo ?? s.min_price_kobo ?? 0,
            })),
          );
        }
      } catch {
        if (!cancelled) setRentalSubs([]);
      }
    })();
    return () => { cancelled = true; };
  }, [rentalCategory]);

  // Mock vehicle health (could come from telematics later)
  const vehicleHealth = useMemo(() => {
    if (!primaryVehicle) return null;
    return [
      { label: "Engine", status: "ok", value: "Healthy", icon: "checkmark-circle" as const, tone: colors.success },
      { label: "Battery", status: "ok", value: "12.4V", icon: "battery-charging" as const, tone: colors.success },
      { label: "Tires", status: "warn", value: "Check pressure", icon: "alert-circle" as const, tone: colors.primary },
      { label: "Service", status: "ok", value: "On track", icon: "construct" as const, tone: colors.success },
    ];
  }, [primaryVehicle]);

  const goBook = (id: string, emergency = false) =>
    router.push({ pathname: "/(customer)/booking", params: { serviceId: id, ...(emergency ? { emergency: "1" } : {}) } });
  // Retained for legacy deep-links from notifications/share intents. Unused
  // by the home tiles which now use goCategory (catalog-driven).
  void goBook;

  /**
   * Navigate to a category landing page so the customer can pick a specific
   * sub-service. This enforces the Home → Category → Sub-Service → Detail →
   * Booking contract instead of one-tapping straight into a booking with a
   * generic legacy service id.
   */
  const goCategory = (slug: string) =>
    router.push({ pathname: "/(customer)/services/[slug]", params: { slug } });

  const relTime = (iso?: string) => {
    if (!iso) return "";
    const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
    if (m < 1) return "just now"; if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60); if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID="customer-home">
      {/* 1. Greeting + vehicle info */}
      <SafeAreaView edges={["top"]} style={styles.hero}>
        <View style={styles.heroTop}>
          <View style={styles.brandCircle}><Text style={styles.brandLetter}>M</Text></View>
          <TouchableOpacity testID="search-chat" onPress={() => router.push("/max")} style={styles.searchPill} activeOpacity={0.7}>
            <Ionicons name="search" size={15} color="#fff" style={{ marginRight: 6 }} />
            <Text style={styles.searchText}>Search & chat</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.greeting}>{greetingWord()},</Text>
        <Text style={styles.greetingName}>{firstName}</Text>
        {primaryVehicle ? (
          <TouchableOpacity testID="open-vehicles" onPress={() => router.push("/(customer)/vehicles")} style={styles.vehiclePill} activeOpacity={0.7}>
            <Ionicons name="car-outline" size={14} color="#fff" />
            <Text style={styles.vehiclePillText}>{primaryVehicle.year} {primaryVehicle.make} {primaryVehicle.model}</Text>
            <Text style={styles.vehiclePillPlate}>{primaryVehicle.plate}</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity testID="add-vehicle" onPress={() => router.push("/(customer)/vehicles")} style={styles.vehiclePill} activeOpacity={0.7}>
            <Ionicons name="add-circle-outline" size={14} color="#fff" />
            <Text style={styles.vehiclePillText}>Add your vehicle</Text>
          </TouchableOpacity>
        )}
      </SafeAreaView>

      <ScrollView
        contentContainerStyle={{ paddingTop: 20, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.textDim} />}
        showsVerticalScrollIndicator={false}
      >
        {/* 2. Emergency Request CTA — routes to the Light Duty Tow category
            landing so the user picks the right tow sub-service (Local Tow,
            Highway Tow, etc.) before booking. */}
        <View style={styles.outerWrap}>
          <TouchableOpacity testID="request-tow-cta" onPress={() => goCategory("light_duty_tow")} activeOpacity={0.9} style={styles.ctaCard}>
            <View style={styles.ctaIcon}><Ionicons name="warning" size={22} color={colors.onPrimary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.ctaTitle}>Request towing now</Text>
              <Text style={styles.ctaSub}>One-tap rescue · ETA ~15 min</Text>
            </View>
            <Ionicons name="chevron-forward" size={22} color="rgba(255,255,255,0.85)" />
          </TouchableOpacity>

          {/* 3. Quick Service shortcuts — open the relevant category landing
              so the customer can pick the exact sub-service. Per the nav
              contract: only sub-services are bookable, not the category. */}
          <View style={styles.quickRow}>
            {QUICK_ACTIONS.map(q => (
              <TouchableOpacity key={q.slug} testID={`quick-${q.slug}`} onPress={() => goCategory(q.slug)} activeOpacity={0.7} style={styles.quickTile}>
                <View style={styles.quickIcon}><Ionicons name={q.icon} size={20} color={colors.primary} /></View>
                <Text style={styles.quickLabel}>{q.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* 4. Availability & ETA Banner */}
          <View style={styles.availStrip}>
            <View style={styles.availDot} />
            <Text style={styles.availText}>
              <Text style={styles.availStrong}>{providers.length}</Text> pros nearby · avg ETA <Text style={styles.availStrong}>15 min</Text>
            </Text>
            <Ionicons name="map-outline" size={18} color={colors.primary} />
          </View>
        </View>

        {/* 5. Active Request Tracking */}
        {activeBooking && (
          <>
            <Text style={styles.sectionTitle}>ACTIVE REQUEST</Text>
            <View style={styles.outerWrap}>
              <TouchableOpacity
                testID="active-tracking"
                onPress={() => router.push({ pathname: "/(customer)/tracking", params: { bookingId: activeBooking.booking_id } })}
                style={styles.activeCard} activeOpacity={0.85}
              >
                <View style={styles.activeIcon}>
                  <Ionicons name="navigate" size={22} color="#fff" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.activeTitle}>{activeBooking.service_name || activeBooking.service_id}</Text>
                  <Text style={styles.activeSub}>
                    <Text style={{ fontWeight: "800" }}>{activeBooking.status.replace("_", " ").toUpperCase()}</Text>
                    {activeBooking.provider_name ? ` · ${activeBooking.provider_name}` : ""}
                  </Text>
                  <Text style={styles.activeTrack}>Tap to track →</Text>
                </View>
                <View style={styles.livePulse}><Text style={styles.liveText}>LIVE</Text></View>
              </TouchableOpacity>
            </View>
          </>
        )}

        {/* 6. Vehicle Health Card */}
        {vehicleHealth && (
          <>
            <Text style={styles.sectionTitle}>VEHICLE HEALTH</Text>
            <View style={styles.outerWrap}>
              <View style={styles.healthCard}>
                {vehicleHealth.map((h, i) => (
                  <View key={h.label} style={[styles.healthRow, i !== vehicleHealth.length - 1 && styles.healthDivider]}>
                    <View style={[styles.healthIcon, { backgroundColor: h.tone === colors.success ? `${colors.success}1A` : colors.primarySoft }]}>
                      <Ionicons name={h.icon} size={18} color={h.tone} />
                    </View>
                    <Text style={styles.healthLabel}>{h.label}</Text>
                    <Text style={[styles.healthValue, { color: h.tone }]}>{h.value}</Text>
                  </View>
                ))}
              </View>
            </View>
          </>
        )}

        {/* 7. Browse Services -- dynamic from website catalog */}
        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>BROWSE SERVICES</Text>
          {webCategories.length > 0 ? (
            <Text style={styles.seeAll}>{webCategories.length} categories</Text>
          ) : null}
        </View>

        <View style={styles.outerWrap}>
          <View style={styles.searchBar}>
            <Ionicons name="search" size={16} color={colors.textDim} />
            <TextInput
              testID="catalog-search"
              value={query}
              onChangeText={setQuery}
              placeholder="Search a service…"
              placeholderTextColor={colors.textMuted}
              style={styles.searchInput}
              returnKeyType="search"
              autoCorrect={false}
            />
            {query ? (
              <TouchableOpacity onPress={() => setQuery("")} testID="catalog-search-clear">
                <Ionicons name="close-circle" size={16} color={colors.textMuted} />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {loading ? (
          <View style={[styles.outerWrap, { gap: 10 }]}>
            <ActivityIndicator color={colors.primary} />
            {[0, 1, 2].map((i) => (
              <View key={i} style={[styles.catRow, { opacity: 0.4 }]}>
                <View style={[styles.catIcon, { backgroundColor: colors.borderSoft }]} />
                <View style={{ flex: 1, gap: 6 }}>
                  <View style={{ height: 14, backgroundColor: colors.borderSoft, borderRadius: 6, width: "55%" }} />
                  <View style={{ height: 11, backgroundColor: colors.borderSoft, borderRadius: 6, width: "85%" }} />
                </View>
              </View>
            ))}
          </View>
        ) : webCategories.length > 0 ? (
          (() => {
            const filtered = query.trim()
              ? webCategories.filter((c) => c.name.toLowerCase().includes(query.trim().toLowerCase()) || c.short_description.toLowerCase().includes(query.trim().toLowerCase()))
              : webCategories;
            if (filtered.length === 0) {
              return (
                <View style={styles.catEmpty}>
                  <Ionicons name="search-outline" size={36} color={colors.textMuted} />
                  <Text style={styles.catEmptyTitle}>No matches</Text>
                  <Text style={styles.catEmptySub}>Try a different search term.</Text>
                </View>
              );
            }
            return (
              <View style={styles.outerWrap}>
                {filtered.map((cat) => (
                  <TouchableOpacity
                    key={cat.id}
                    testID={`category-${cat.slug}`}
                    activeOpacity={0.7}
                    style={styles.catRow}
                    onPress={() => router.push({ pathname: "/(customer)/services/[slug]", params: { slug: cat.slug } })}
                  >
                    <View style={styles.catIcon}>
                      <Ionicons name={iconForCatalog(cat.icon)} size={22} color={colors.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.catTitle}>{cat.name}</Text>
                      {cat.short_description ? (
                        <Text style={styles.catSub} numberOfLines={2}>{cat.short_description}</Text>
                      ) : null}
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                  </TouchableOpacity>
                ))}
              </View>
            );
          })()
        ) : (
          // No legacy fallback — the website catalog (Postgres) is the single
          // source of truth. If it fails to load, show an empty state rather
          // than mobile-only hardcoded definitions.
          <View style={styles.catEmpty}>
            <Ionicons name="cloud-offline-outline" size={36} color={colors.textMuted} />
            <Text style={styles.catEmptyTitle}>Catalog unavailable</Text>
            <Text style={styles.catEmptySub}>
              Pull down to refresh. We&apos;ll reconnect to the service catalog as soon as the network is back.
            </Text>
          </View>
        )}

        {/* 8. Rental Availability — sourced from website catalog (Postgres). */}
        {rentalCategory && (
          <>
            <Text style={styles.sectionTitle}>RENTAL AVAILABILITY</Text>
            <View style={styles.outerWrap}>
              <TouchableOpacity
                onPress={() => goCategory(rentalCategory.slug)}
                testID="rental-card"
                activeOpacity={0.85}
                style={styles.rentalCard}
              >
                <View style={styles.rentalHeader}>
                  <View style={styles.rentalIcon}><Ionicons name="key" size={22} color={colors.primary} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>{rentalCategory.name}</Text>
                    <Text style={styles.rowSub}>
                      {rentalSubs.length > 0
                        ? `${rentalSubs.length} vehicle types available now`
                        : rentalCategory.short_description}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </View>
                {rentalSubs.length > 0 && (
                  <View style={styles.rentalChips}>
                    {rentalSubs.map((r) => (
                      <View key={r.id} style={styles.rentalChip}>
                        <View style={styles.rentalChipDot} />
                        <Text style={styles.rentalChipText}>{r.name}</Text>
                        <Text style={styles.rentalChipPrice}>{formatPrice(r.price)}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </TouchableOpacity>
            </View>
          </>
        )}

        {/* 9. Promotions / Membership */}
        <Text style={styles.sectionTitle}>MEMBERSHIP</Text>
        <View style={styles.outerWrap}>
          <View style={styles.promoCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.promoTag}>⭐ MAXTON PREMIUM</Text>
              <Text style={styles.promoTitle}>Unlimited rescues. Priority dispatch.</Text>
              <Text style={styles.promoSub}>20% off all services · 24/7 concierge</Text>
              <View style={styles.promoBtn}>
                <Text style={styles.promoBtnText}>Upgrade for ₦4,999/mo</Text>
                <Ionicons name="arrow-forward" size={14} color={colors.primary} />
              </View>
            </View>
          </View>
        </View>

        {/* 10. Recent Activity */}
        {recentActivity.length > 0 && (
          <>
            <View style={styles.sectionRow}>
              <Text style={styles.sectionTitle}>RECENT ACTIVITY</Text>
              <TouchableOpacity testID="goto-history" onPress={() => router.push("/(customer)/history")}>
                <Text style={styles.seeAll}>See all</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.list}>
              {recentActivity.map((b, i) => (
                <TouchableOpacity key={b.booking_id} testID={`recent-${b.booking_id}`}
                  onPress={() => router.push({ pathname: "/(customer)/tracking", params: { bookingId: b.booking_id } })}
                  style={[styles.row, i !== recentActivity.length - 1 && styles.rowDivider]} activeOpacity={0.55}>
                  <View style={styles.rowIcon}>
                    <Ionicons name={b.status === "completed" ? "checkmark-circle" : b.status === "cancelled" ? "close-circle" : "time"} size={20}
                      color={b.status === "completed" ? colors.success : b.status === "cancelled" ? colors.emergency : colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>{b.service_name || b.service_id}</Text>
                    <Text style={styles.rowSub}>{relTime(b.created_at)} · {b.status.replace("_", " ")}</Text>
                  </View>
                  <Text style={styles.rowPrice}>{formatPrice(b.price || 0)}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}

        <View style={styles.trust}>
          <Ionicons name="shield-checkmark-outline" size={14} color={colors.textMuted} />
          <Text style={styles.trustText}>24/7 roadside · Verified providers · Insured payouts</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.primary, paddingHorizontal: 20, paddingBottom: 24 },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  brandCircle: { width: 34, height: 34, borderRadius: 17, backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" },
  brandLetter: { color: "#fff", fontSize: 16, fontWeight: "900" },
  searchPill: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 100, backgroundColor: "rgba(255,255,255,0.15)" },
  searchText: { color: "#fff", fontSize: 13, fontWeight: "600" },
  greeting: { color: "rgba(255,255,255,0.85)", fontSize: 15, fontWeight: "500", marginTop: 22 },
  greetingName: { color: "#fff", fontSize: 30, fontWeight: "900", letterSpacing: -0.8, marginTop: 2 },
  vehiclePill: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 100, backgroundColor: "rgba(255,255,255,0.15)", marginTop: 10 },
  vehiclePillText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  vehiclePillPlate: { color: "rgba(255,255,255,0.92)", fontSize: 11, fontWeight: "600", marginLeft: 4, paddingLeft: 8, borderLeftWidth: 1, borderLeftColor: "rgba(255,255,255,0.35)" },

  outerWrap: { paddingHorizontal: 20 },

  ctaCard: { flexDirection: "row", alignItems: "center", backgroundColor: colors.primary, paddingVertical: 16, paddingHorizontal: 18, borderRadius: 16, gap: 14 },
  ctaIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" },
  ctaTitle: { color: colors.onPrimary, fontSize: 16, fontWeight: "800" },
  ctaSub: { color: "rgba(255,255,255,0.78)", fontSize: 12, marginTop: 3, fontWeight: "500" },

  quickRow: { flexDirection: "row", gap: 10, marginTop: 14 },
  quickTile: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, paddingVertical: 14, alignItems: "center", gap: 8 },
  quickIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  quickLabel: { color: colors.text, fontSize: 12, fontWeight: "700" },

  availStrip: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 12, marginTop: 12, borderRadius: 12, backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.borderSoft },
  availDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success },
  availText: { color: colors.textDim, fontSize: 12, flex: 1 },
  availStrong: { color: colors.text, fontWeight: "800" },

  sectionTitle: { color: colors.textDim, fontSize: 11, fontWeight: "800", letterSpacing: 1.5, marginTop: 22, marginBottom: 10, marginHorizontal: 24 },
  sectionRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginRight: 24 },
  seeAll: { color: colors.primary, fontSize: 12, fontWeight: "700", marginTop: 22, marginBottom: 10 },

  // Active booking
  activeCard: { flexDirection: "row", alignItems: "center", backgroundColor: colors.primary, padding: 14, borderRadius: 14, gap: 12 },
  activeIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" },
  activeTitle: { color: colors.onPrimary, fontSize: 15, fontWeight: "800" },
  activeSub: { color: "rgba(255,255,255,0.85)", fontSize: 12, marginTop: 3 },
  activeTrack: { color: "rgba(255,255,255,0.85)", fontSize: 11, fontWeight: "700", marginTop: 4, letterSpacing: 0.3 },
  livePulse: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 100, backgroundColor: colors.emergency },
  liveText: { color: "#fff", fontSize: 9, fontWeight: "900", letterSpacing: 1 },

  // Vehicle health
  healthCard: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, overflow: "hidden" },
  healthRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 12, gap: 12 },
  healthDivider: { borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  healthIcon: { width: 32, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  healthLabel: { color: colors.text, fontSize: 13, fontWeight: "700", flex: 1 },
  healthValue: { fontSize: 12, fontWeight: "800" },

  // List rows
  list: { marginHorizontal: 20, backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.borderSoft, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 14, gap: 12 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  rowIcon: { width: 38, height: 38, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  rowTitle: { color: colors.text, fontSize: 14, fontWeight: "700" },
  rowSub: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  rowPrice: { color: colors.text, fontSize: 13, fontWeight: "800" },
  rowEta: { color: colors.textMuted, fontSize: 11, marginTop: 2 },

  // Rental
  rentalCard: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 14 },
  rentalHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  rentalIcon: { width: 38, height: 38, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  rentalChips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 12 },
  rentalChip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 100, borderWidth: 1, borderColor: colors.borderSoft, backgroundColor: colors.surfaceAlt },
  rentalChipDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.success },
  rentalChipText: { color: colors.text, fontSize: 11, fontWeight: "700" },
  rentalChipPrice: { color: colors.primary, fontSize: 11, fontWeight: "800" },

  // Promo
  promoCard: { backgroundColor: colors.primarySoft, borderRadius: 16, padding: 18, borderWidth: 1, borderColor: colors.primary, gap: 4 },
  promoTag: { color: colors.primary, fontSize: 10, fontWeight: "900", letterSpacing: 1.5 },
  promoTitle: { color: colors.text, fontSize: 17, fontWeight: "800", marginTop: 8, letterSpacing: -0.3 },
  promoSub: { color: colors.textDim, fontSize: 13, marginTop: 4 },
  promoBtn: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12 },
  promoBtnText: { color: colors.primary, fontSize: 13, fontWeight: "800" },

  trust: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6, marginTop: 24, paddingHorizontal: 20 },
  trustText: { color: colors.textMuted, fontSize: 11, letterSpacing: 0.3 },

  // Phase 5B: dynamic catalog rendering
  searchBar: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft, borderRadius: 100, paddingHorizontal: 14, height: 42 },
  searchInput: { flex: 1, color: colors.text, fontSize: 14, paddingVertical: 0 },
  catRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.borderSoft, marginBottom: 10 },
  catIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.primarySoft, justifyContent: "center", alignItems: "center" },
  catTitle: { color: colors.text, fontWeight: "800", fontSize: 15 },
  catSub: { color: colors.textDim, fontSize: 12, marginTop: 2, lineHeight: 16 },
  catEmpty: { paddingHorizontal: 40, paddingVertical: 40, alignItems: "center", gap: 8 },
  catEmptyTitle: { color: colors.text, fontSize: 15, fontWeight: "800" },
  catEmptySub: { color: colors.textDim, fontSize: 12, textAlign: "center" },
});

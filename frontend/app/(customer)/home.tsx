import { useEffect, useState, useCallback, useMemo } from "react";
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, RefreshControl, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { api, colors, formatPrice, DEFAULT_LOCATION } from "@/src/api";
import { useAuth } from "@/src/context/AuthContext";

type Service = { id: string; name: string; category: string; icon: string; base_price: number; eta_min: number; desc: string };
type Booking = { booking_id: string; service_id: string; status: string; price?: number; created_at?: string };

function serviceIcon(id: string, cat: string): keyof typeof Ionicons.glyphMap {
  const byId: Record<string, keyof typeof Ionicons.glyphMap> = {
    mechanic: "construct-outline",
    tow_light: "car-sport-outline",
    tow_heavy: "bus-outline",
    tire_change: "disc-outline",
    battery_boost: "battery-charging-outline",
    car_rental: "key-outline",
    lockout: "lock-closed-outline",
  };
  if (byId[id]) return byId[id];
  const byCat: Record<string, keyof typeof Ionicons.glyphMap> = {
    mechanic: "construct-outline", tow: "car-sport-outline", tire: "disc-outline",
    battery: "battery-charging-outline", rental: "key-outline", lockout: "lock-closed-outline",
  };
  return byCat[cat] || "construct-outline";
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

const QUICK_ACTIONS: { id: string; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: "tow_light", label: "Tow", icon: "car-sport-outline" },
  { id: "battery_boost", label: "Battery", icon: "battery-charging-outline" },
  { id: "tire_change", label: "Tire", icon: "disc-outline" },
  { id: "lockout", label: "Lockout", icon: "lock-closed-outline" },
];

export default function Home() {
  const router = useRouter();
  const { user } = useAuth();
  const [services, setServices] = useState<Service[]>([]);
  const [providers, setProviders] = useState<any[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<"services" | "updates">("services");

  const load = useCallback(async () => {
    try {
      const [s, p, b] = await Promise.all([
        api.get("/services"),
        api.get(`/providers/nearby?lat=${DEFAULT_LOCATION.lat}&lng=${DEFAULT_LOCATION.lng}`),
        api.get("/bookings").catch(() => ({ data: { bookings: [] } })),
      ]);
      setServices(s.data.services);
      setProviders(p.data.providers);
      setBookings(b.data.bookings || []);
    } catch (e) {}
    setLoading(false);
    setRefreshing(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const firstName = (user?.name || "Driver").split(" ")[0];

  // Updates feed (provider matches, status changes, receipts)
  const updates = useMemo(() => {
    type Row = { key: string; icon: keyof typeof Ionicons.glyphMap; tone: "info" | "success" | "danger"; title: string; sub: string; time: number; bookingId: string };
    const list: Row[] = [];
    for (const b of bookings) {
      const svc = services.find(s => s.id === b.service_id);
      const name = svc?.name || b.service_id;
      const t = b.created_at ? new Date(b.created_at).getTime() : Date.now();
      list.push({ key: `${b.booking_id}-created`, icon: "checkmark-circle-outline", tone: "info", title: `Request placed · ${name}`, sub: `Booking #${b.booking_id.slice(-6)}`, time: t, bookingId: b.booking_id });
      if (["assigned", "arrived", "in_progress", "completed"].includes(b.status)) list.push({ key: `${b.booking_id}-matched`, icon: "person-circle-outline", tone: "info", title: `Provider matched · ${name}`, sub: `Booking #${b.booking_id.slice(-6)}`, time: t + 60_000, bookingId: b.booking_id });
      if (["arrived", "in_progress", "completed"].includes(b.status)) list.push({ key: `${b.booking_id}-arrived`, icon: "location-outline", tone: "info", title: `Driver arrived · ${name}`, sub: `Booking #${b.booking_id.slice(-6)}`, time: t + 120_000, bookingId: b.booking_id });
      if (b.status === "completed") list.push({ key: `${b.booking_id}-receipt`, icon: "receipt-outline", tone: "success", title: `Receipt · ${formatPrice(b.price || 0)}`, sub: `${name} completed`, time: t + 180_000, bookingId: b.booking_id });
      if (b.status === "cancelled") list.push({ key: `${b.booking_id}-cancel`, icon: "close-circle-outline", tone: "danger", title: `Cancelled · ${name}`, sub: `Booking #${b.booking_id.slice(-6)}`, time: t + 60_000, bookingId: b.booking_id });
    }
    return list.sort((a, b) => b.time - a.time).slice(0, 30);
  }, [bookings, services]);

  const relTime = (ms: number) => {
    const m = Math.floor(Math.max(0, Date.now() - ms) / 60_000);
    if (m < 1) return "just now"; if (m < 60) return `${m}m`; const h = Math.floor(m / 60);
    if (h < 24) return `${h}h`; return `${Math.floor(h / 24)}d`;
  };

  const goBook = (id: string, emergency = false) =>
    router.push({ pathname: "/(customer)/booking", params: { serviceId: id, ...(emergency ? { emergency: "1" } : {}) } });

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID="customer-home">
      {/* ── Hero ─────────────────────────────────────────── */}
      <SafeAreaView edges={["top"]} style={styles.hero}>
        <View style={styles.heroTop}>
          <View style={styles.brandCircle}><Text style={styles.brandLetter}>M</Text></View>
          <TouchableOpacity testID="search-chat" onPress={() => router.push("/max")} style={styles.searchPill} activeOpacity={0.7}>
            <Ionicons name="search" size={15} color="#fff" style={{ marginRight: 6 }} />
            <Text style={styles.searchText}>Search & chat</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.greeting}>{greeting()},</Text>
        <Text style={styles.greetingName}>{firstName}</Text>
        <View style={styles.locRow}>
          <Ionicons name="location-outline" size={13} color="rgba(255,255,255,0.78)" />
          <Text style={styles.locText}>{DEFAULT_LOCATION.address}</Text>
        </View>
      </SafeAreaView>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: 20, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.textDim} />}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Primary CTA ───────────────────────────────── */}
        <View style={styles.outerWrap}>
          <TouchableOpacity
            testID="request-tow-cta"
            onPress={() => goBook("tow_light", true)}
            activeOpacity={0.9}
            style={styles.ctaCard}
          >
            <View style={styles.ctaIcon}><Ionicons name="car-sport" size={22} color={colors.onPrimary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.ctaTitle}>Request towing now</Text>
              <Text style={styles.ctaSub}>One-tap rescue · ETA ~15 min</Text>
            </View>
            <Ionicons name="chevron-forward" size={22} color="rgba(255,255,255,0.85)" />
          </TouchableOpacity>

          {/* ── Quick actions ────────────────────────────── */}
          <View style={styles.quickRow}>
            {QUICK_ACTIONS.map(q => (
              <TouchableOpacity key={q.id} testID={`quick-${q.id}`} onPress={() => goBook(q.id)} activeOpacity={0.7} style={styles.quickTile}>
                <View style={styles.quickIcon}>
                  <Ionicons name={q.icon} size={20} color={colors.primary} />
                </View>
                <Text style={styles.quickLabel}>{q.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* ── Availability strip ───────────────────────── */}
          <View style={styles.availStrip}>
            <View style={styles.availDot} />
            <Text style={styles.availText}>
              <Text style={styles.availStrong}>{providers.length}</Text> pros available · avg ETA <Text style={styles.availStrong}>15 min</Text>
            </Text>
            <TouchableOpacity testID="view-map" onPress={() => router.push("/(customer)/tracking" as any)} hitSlop={10}>
              <Ionicons name="map-outline" size={18} color={colors.primary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Tab segment ───────────────────────────────── */}
        <View style={styles.tabWrap}>
          <TouchableOpacity testID="tab-services" onPress={() => setTab("services")} style={styles.tabBtn}>
            <Text style={[styles.tabText, tab === "services" && styles.tabTextActive]}>Browse services</Text>
            <View style={[styles.tabUnderline, tab === "services" && styles.tabUnderlineActive]} />
          </TouchableOpacity>
          <TouchableOpacity testID="tab-updates" onPress={() => setTab("updates")} style={styles.tabBtn}>
            <Text style={[styles.tabText, tab === "updates" && styles.tabTextActive]}>My updates</Text>
            <View style={[styles.tabUnderline, tab === "updates" && styles.tabUnderlineActive]} />
          </TouchableOpacity>
        </View>

        {tab === "services" ? (
          loading ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: 32 }} />
          ) : (
            <View style={styles.list}>
              {services.map((s, i) => (
                <TouchableOpacity
                  key={s.id}
                  testID={`service-${s.id}`}
                  onPress={() => goBook(s.id)}
                  style={[styles.row, i !== services.length - 1 && styles.rowDivider]}
                  activeOpacity={0.55}
                >
                  <View style={styles.rowIcon}>
                    <Ionicons name={serviceIcon(s.id, s.category)} size={20} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>{s.name}</Text>
                    <Text style={styles.rowSub}>{s.desc}</Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={styles.rowPrice}>From {formatPrice(s.base_price)}</Text>
                    <Text style={styles.rowEta}>~{s.eta_min} min</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )
        ) : (
          <View style={styles.list}>
            {updates.length === 0 ? (
              <View style={styles.empty}>
                <Ionicons name="notifications-outline" size={32} color={colors.textMuted} />
                <Text style={styles.emptyTitle}>No updates yet</Text>
                <Text style={styles.emptySub}>Provider matches, ETAs and receipts will appear here.</Text>
              </View>
            ) : updates.map((u, i) => {
              const tone = u.tone === "success" ? colors.success : u.tone === "danger" ? colors.emergency : colors.primary;
              return (
                <TouchableOpacity
                  key={u.key}
                  testID={`update-${u.key}`}
                  onPress={() => router.push({ pathname: "/(customer)/tracking", params: { bookingId: u.bookingId } })}
                  style={[styles.row, i !== updates.length - 1 && styles.rowDivider]}
                  activeOpacity={0.6}
                >
                  <View style={styles.rowIcon}>
                    <Ionicons name={u.icon} size={20} color={tone} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{u.title}</Text>
                    <Text style={styles.rowSub} numberOfLines={1}>{u.sub}</Text>
                  </View>
                  <Text style={styles.rowTime}>{relTime(u.time)}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* Footer trust note */}
        <View style={styles.trust}>
          <Ionicons name="shield-checkmark-outline" size={14} color={colors.textMuted} />
          <Text style={styles.trustText}>24/7 roadside · Verified providers · Insured payouts</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  // Hero — compact, refined
  hero: { backgroundColor: colors.primary, paddingHorizontal: 20, paddingBottom: 24 },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  brandCircle: { width: 34, height: 34, borderRadius: 17, backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" },
  brandLetter: { color: "#fff", fontSize: 16, fontWeight: "900" },
  searchPill: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 100, backgroundColor: "rgba(255,255,255,0.15)" },
  searchText: { color: "#fff", fontSize: 13, fontWeight: "600" },
  greeting: { color: "rgba(255,255,255,0.85)", fontSize: 16, fontWeight: "500", marginTop: 28 },
  greetingName: { color: "#fff", fontSize: 32, fontWeight: "900", letterSpacing: -0.8, marginTop: 2 },
  locRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6 },
  locText: { color: "rgba(255,255,255,0.78)", fontSize: 12, fontWeight: "500" },

  // Body wrap
  outerWrap: { paddingHorizontal: 20 },

  // Primary CTA
  ctaCard: { flexDirection: "row", alignItems: "center", backgroundColor: colors.primary, paddingVertical: 16, paddingHorizontal: 18, borderRadius: 16, gap: 14, shadowColor: colors.primary, shadowOpacity: 0.22, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  ctaIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" },
  ctaTitle: { color: colors.onPrimary, fontSize: 16, fontWeight: "800" },
  ctaSub: { color: "rgba(255,255,255,0.78)", fontSize: 12, marginTop: 3, fontWeight: "500" },

  // Quick actions
  quickRow: { flexDirection: "row", gap: 10, marginTop: 14 },
  quickTile: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, paddingVertical: 14, alignItems: "center", gap: 8 },
  quickIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  quickLabel: { color: colors.text, fontSize: 12, fontWeight: "700" },

  // Availability strip
  availStrip: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 12, marginTop: 14, borderRadius: 12, backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.borderSoft },
  availDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success },
  availText: { color: colors.textDim, fontSize: 12, flex: 1 },
  availStrong: { color: colors.text, fontWeight: "800" },

  // Tabs
  tabWrap: { flexDirection: "row", paddingHorizontal: 20, marginTop: 28, borderBottomWidth: 1, borderBottomColor: colors.border },
  tabBtn: { flex: 1, alignItems: "center", paddingVertical: 12 },
  tabText: { color: colors.textDim, fontSize: 14, fontWeight: "700" },
  tabTextActive: { color: colors.primary },
  tabUnderline: { height: 2.5, backgroundColor: "transparent", width: "100%", marginTop: 10, borderRadius: 3 },
  tabUnderlineActive: { backgroundColor: colors.primary },

  // List
  list: { marginHorizontal: 20, marginTop: 8, backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.borderSoft, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 14, gap: 12 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  rowIcon: { width: 38, height: 38, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  rowTitle: { color: colors.text, fontSize: 14, fontWeight: "700" },
  rowSub: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  rowPrice: { color: colors.text, fontSize: 13, fontWeight: "800" },
  rowEta: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  rowTime: { color: colors.textMuted, fontSize: 11, fontWeight: "600" },

  empty: { padding: 32, alignItems: "center", gap: 8 },
  emptyTitle: { color: colors.text, fontSize: 14, fontWeight: "700", marginTop: 8 },
  emptySub: { color: colors.textDim, fontSize: 12, textAlign: "center", maxWidth: 260 },

  // Trust footer
  trust: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6, marginTop: 24, paddingHorizontal: 20 },
  trustText: { color: colors.textMuted, fontSize: 11, letterSpacing: 0.3 },
});

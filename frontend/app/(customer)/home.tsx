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

export default function Home() {
  const router = useRouter();
  const { user } = useAuth();
  const [services, setServices] = useState<Service[]>([]);
  const [providers, setProviders] = useState<any[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<"services" | "updates">("services");
  const [open, setOpen] = useState<Record<string, boolean>>({ services: true, active: true, history: false });

  // Build a chronological activity feed from booking data — provider matches,
  // status changes, ETA updates and receipts.
  const updates = useMemo(() => {
    type UpdateRow = {
      key: string;
      icon: keyof typeof Ionicons.glyphMap;
      tone: "info" | "success" | "warn" | "danger";
      title: string;
      sub: string;
      time: number;
      bookingId: string;
    };
    const list: UpdateRow[] = [];
    for (const b of bookings) {
      const svc = services.find(s => s.id === b.service_id);
      const name = svc?.name || b.service_id;
      const t = b.created_at ? new Date(b.created_at).getTime() : Date.now();
      // 1. Booking created
      list.push({
        key: `${b.booking_id}-created`,
        icon: "checkmark-circle-outline",
        tone: "info",
        title: `Request placed · ${name}`,
        sub: `Booking #${b.booking_id.slice(-6)} · waiting for provider`,
        time: t,
        bookingId: b.booking_id,
      });
      // 2. Provider matched
      if (["assigned", "arrived", "in_progress", "completed"].includes(b.status)) {
        list.push({
          key: `${b.booking_id}-matched`,
          icon: "person-circle-outline",
          tone: "info",
          title: `Provider matched · ${name}`,
          sub: `A driver has accepted booking #${b.booking_id.slice(-6)}`,
          time: t + 60_000,
          bookingId: b.booking_id,
        });
      }
      // 3. Arrived
      if (["arrived", "in_progress", "completed"].includes(b.status)) {
        list.push({
          key: `${b.booking_id}-arrived`,
          icon: "location-outline",
          tone: "info",
          title: `Driver arrived · ${name}`,
          sub: `Booking #${b.booking_id.slice(-6)} · ETA reached`,
          time: t + 120_000,
          bookingId: b.booking_id,
        });
      }
      // 4. Completed with receipt
      if (b.status === "completed") {
        list.push({
          key: `${b.booking_id}-receipt`,
          icon: "receipt-outline",
          tone: "success",
          title: `Receipt · ${formatPrice(b.price || 0)}`,
          sub: `${name} completed · booking #${b.booking_id.slice(-6)}`,
          time: t + 180_000,
          bookingId: b.booking_id,
        });
      }
      // 5. Cancelled
      if (b.status === "cancelled") {
        list.push({
          key: `${b.booking_id}-cancelled`,
          icon: "close-circle-outline",
          tone: "danger",
          title: `Cancelled · ${name}`,
          sub: `Booking #${b.booking_id.slice(-6)} was cancelled`,
          time: t + 60_000,
          bookingId: b.booking_id,
        });
      }
    }
    return list.sort((a, b) => b.time - a.time).slice(0, 30);
  }, [bookings, services]);

  // Helper: pretty relative time
  const relTime = (ms: number) => {
    const diff = Math.max(0, Date.now() - ms);
    const m = Math.floor(diff / 60_000);
    if (m < 1) return "just now";
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
  };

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
  const active = useMemo(() => bookings.filter(b => !["completed", "cancelled"].includes(b.status)), [bookings]);
  const completed = useMemo(() => bookings.filter(b => b.status === "completed").slice(0, 5), [bookings]);
  const totalSpent = useMemo(() => completed.reduce((sum, b) => sum + (b.price || 0), 0), [completed]);
  const attention = active.length;

  const toggle = (k: string) => setOpen(o => ({ ...o, [k]: !o[k] }));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID="customer-home">
      {/* ── Hero header: navy blue ────────────────────────── */}
      <SafeAreaView edges={["top"]} style={styles.hero}>
        <View style={styles.heroTop}>
          <View style={styles.brandWrap}>
            <View style={styles.brandCircle}><Text style={styles.brandLetter}>M</Text></View>
          </View>
          <TouchableOpacity testID="search-chat" onPress={() => router.push("/max")} style={styles.searchPill} activeOpacity={0.7}>
            <Ionicons name="search" size={16} color="#fff" style={{ marginRight: 6 }} />
            <Text style={styles.searchText}>Search & chat</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.greeting}>{greeting()}, {firstName}</Text>
      </SafeAreaView>

      {/* ── Body ────────────────────────────────────────── */}
      <ScrollView
        style={{ flex: 1, marginTop: -28 }}
        contentContainerStyle={{ paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.textDim} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Attention banner */}
        <View style={styles.alertWrap}>
          <View style={styles.alertCard}>
            <View style={styles.alertBadge}><Text style={styles.alertBadgeText}>{attention}</Text></View>
            <Text style={styles.alertText}>
              {attention === 0 ? "All clear — no active jobs" : `${attention} ${attention === 1 ? "job" : "jobs"} in progress.`}
            </Text>
            <Ionicons name={attention > 0 ? "chevron-down" : "checkmark-circle"} size={20} color={attention > 0 ? colors.primary : colors.success} />
          </View>
        </View>

        {/* Tab segment */}
        <View style={styles.tabWrap}>
          <TouchableOpacity testID="tab-services" onPress={() => setTab("services")} style={styles.tabBtn}>
            <Text style={[styles.tabText, tab === "services" && styles.tabTextActive]}>My services</Text>
            <View style={[styles.tabUnderline, tab === "services" && styles.tabUnderlineActive]} />
          </TouchableOpacity>
          <TouchableOpacity testID="tab-updates" onPress={() => setTab("updates")} style={styles.tabBtn}>
            <Text style={[styles.tabText, tab === "updates" && styles.tabTextActive]}>My updates</Text>
            <View style={[styles.tabUnderline, tab === "updates" && styles.tabUnderlineActive]} />
          </TouchableOpacity>
        </View>

        {tab === "services" ? (
          <>
            {/* Active bookings section */}
            {active.length > 0 && (
              <Section title="Active jobs" count={active.length} expanded={open.active} onToggle={() => toggle("active")}>
                {active.map((b, i) => {
                  const svc = services.find(s => s.id === b.service_id);
                  return (
                    <View key={b.booking_id} style={[styles.row, i === active.length - 1 && { borderBottomWidth: 0 }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>{svc?.name || b.service_id} <Text style={styles.rowMeta}>({b.booking_id.slice(-6)})</Text></Text>
                        <Text style={styles.rowSub}>Status: <Text style={{ color: colors.primary, fontWeight: "700", textTransform: "uppercase" }}>{b.status.replace("_", " ")}</Text></Text>
                      </View>
                      <TouchableOpacity testID={`track-${b.booking_id}`} onPress={() => router.push({ pathname: "/(customer)/tracking", params: { id: b.booking_id } })}>
                        <Ionicons name="navigate" size={20} color={colors.primary} />
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </Section>
            )}

            {/* Roadside services section */}
            <Section
              title="Roadside services"
              count={services.length}
              expanded={open.services}
              onToggle={() => toggle("services")}
            >
              {loading ? (
                <ActivityIndicator color={colors.primary} style={{ paddingVertical: 24 }} />
              ) : (
                <>
                  {services.map((s, i) => (
                    <TouchableOpacity
                      key={s.id}
                      testID={`service-${s.id}`}
                      onPress={() => router.push({ pathname: "/(customer)/booking", params: { serviceId: s.id } })}
                      style={[styles.row, i === services.length - 1 && { borderBottomWidth: 0 }]}
                      activeOpacity={0.6}
                    >
                      <View style={styles.rowIcon}>
                        <Ionicons name={serviceIcon(s.id, s.category)} size={20} color={colors.primary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>{s.name} <Text style={styles.rowMeta}>({s.eta_min}m)</Text></Text>
                        <Text style={styles.rowSub}>From {formatPrice(s.base_price)}</Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                    </TouchableOpacity>
                  ))}
                  <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>Nearby pros:</Text>
                    <Text style={styles.totalValue}>{providers.length} online · avg ETA 15m</Text>
                  </View>
                  <TouchableOpacity testID="emergency-link" onPress={() => router.push({ pathname: "/(customer)/booking", params: { serviceId: "tow_light", emergency: "1" } })} style={styles.linkRow}>
                    <Text style={styles.link}>Request emergency rescue</Text>
                    <Ionicons name="add-circle-outline" size={20} color={colors.primary} />
                  </TouchableOpacity>
                </>
              )}
            </Section>

            {/* Recent history section */}
            <Section title="Recent history" count={completed.length} expanded={open.history} onToggle={() => toggle("history")}>
              {completed.length === 0 ? (
                <Text style={styles.empty}>No completed jobs yet.</Text>
              ) : (
                <>
                  {completed.map((b, i) => {
                    const svc = services.find(s => s.id === b.service_id);
                    return (
                      <View key={b.booking_id} style={[styles.row, i === completed.length - 1 && { borderBottomWidth: 0 }]}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.rowTitle}>{svc?.name || b.service_id} <Text style={styles.rowMeta}>({b.booking_id.slice(-6)})</Text></Text>
                          <Text style={styles.rowSub}>{b.created_at ? new Date(b.created_at).toLocaleDateString() : "—"}</Text>
                        </View>
                        <Text style={styles.rowAmount}>{formatPrice(b.price || 0)}</Text>
                      </View>
                    );
                  })}
                  <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>Lifetime spent:</Text>
                    <Text style={styles.totalValue}>{formatPrice(totalSpent)}</Text>
                  </View>
                  <TouchableOpacity testID="goto-history" onPress={() => router.push("/(customer)/history")} style={styles.linkRow}>
                    <Text style={styles.link}>View full history</Text>
                    <Ionicons name="chevron-forward" size={18} color={colors.primary} />
                  </TouchableOpacity>
                </>
              )}
            </Section>
          </>
        ) : (
          <View style={{ paddingHorizontal: 20, paddingTop: 8 }}>
            {updates.length === 0 ? (
              <View style={[styles.section, { padding: 24, alignItems: "center" }]}>
                <Ionicons name="notifications-outline" size={36} color={colors.textMuted} />
                <Text style={[styles.empty, { marginTop: 12 }]}>No new updates.</Text>
                <Text style={[styles.empty, { fontSize: 12 }]}>Provider matches, ETAs and receipts will appear here.</Text>
              </View>
            ) : (
              <View style={[styles.section, { marginHorizontal: 0 }]}>
                {updates.map((u, i) => {
                  const toneColor =
                    u.tone === "success" ? colors.success :
                    u.tone === "danger" ? colors.emergency :
                    u.tone === "warn" ? colors.emergency :
                    colors.primary;
                  return (
                    <TouchableOpacity
                      key={u.key}
                      testID={`update-${u.key}`}
                      onPress={() => router.push({ pathname: "/(customer)/tracking", params: { id: u.bookingId } })}
                      style={[styles.row, i === updates.length - 1 && { borderBottomWidth: 0 }]}
                      activeOpacity={0.6}
                    >
                      <View style={[styles.rowIcon, { backgroundColor: colors.primarySoft }]}>
                        <Ionicons name={u.icon} size={20} color={toneColor} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle} numberOfLines={1}>{u.title}</Text>
                        <Text style={styles.rowSub} numberOfLines={1}>{u.sub}</Text>
                      </View>
                      <Text style={styles.updTime}>{relTime(u.time)}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

// ── Accordion section helper ────────────────────────────
function Section({ title, count, expanded, onToggle, children }: { title: string; count: number; expanded: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <TouchableOpacity onPress={onToggle} style={styles.sectionHeader} activeOpacity={0.7} testID={`section-${title.toLowerCase().replace(/\s/g, "-")}`}>
        <Text style={styles.sectionTitle}>{title} <Text style={styles.sectionCount}>({count})</Text></Text>
        <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={20} color={colors.primary} />
      </TouchableOpacity>
      {expanded && <View>{children}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  // Hero
  hero: { backgroundColor: colors.primary, paddingHorizontal: 20, paddingBottom: 40 },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 4 },
  brandWrap: { flexDirection: "row", alignItems: "center" },
  brandCircle: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" },
  brandLetter: { color: "#fff", fontSize: 18, fontWeight: "900" },
  searchPill: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 9, borderRadius: 100, backgroundColor: "rgba(255,255,255,0.18)" },
  searchText: { color: "#fff", fontSize: 13, fontWeight: "600" },
  greeting: { color: "#fff", fontSize: 30, fontWeight: "900", letterSpacing: -0.8, marginTop: 28 },

  // Alert
  alertWrap: { paddingHorizontal: 20 },
  alertCard: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, padding: 16, borderRadius: 14, gap: 12, shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  alertBadge: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  alertBadgeText: { color: colors.onPrimary, fontWeight: "900", fontSize: 12 },
  alertText: { flex: 1, color: colors.text, fontSize: 14, fontWeight: "600" },

  // Tabs
  tabWrap: { flexDirection: "row", paddingHorizontal: 20, marginTop: 18, borderBottomWidth: 1, borderBottomColor: colors.border },
  tabBtn: { flex: 1, alignItems: "center", paddingVertical: 12 },
  tabText: { color: colors.textDim, fontSize: 15, fontWeight: "700" },
  tabTextActive: { color: colors.primary },
  tabUnderline: { height: 3, backgroundColor: "transparent", width: "100%", marginTop: 10, borderRadius: 3 },
  tabUnderlineActive: { backgroundColor: colors.primary },

  // Section card
  section: { marginHorizontal: 20, marginTop: 16, backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.borderSoft, overflow: "hidden" },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 16 },
  sectionTitle: { color: colors.primary, fontSize: 15, fontWeight: "800" },
  sectionCount: { color: colors.textDim, fontWeight: "600" },

  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.borderSoft, gap: 12 },
  rowIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  rowTitle: { color: colors.text, fontSize: 14, fontWeight: "700" },
  rowMeta: { color: colors.textMuted, fontWeight: "500" },
  rowSub: { color: colors.textDim, fontSize: 12, marginTop: 3 },
  rowAmount: { color: colors.text, fontSize: 14, fontWeight: "800" },
  updTime: { color: colors.textMuted, fontSize: 11, fontWeight: "600" },

  totalRow: { flexDirection: "row", justifyContent: "space-between", padding: 16, borderTopWidth: 1, borderTopColor: colors.borderSoft },
  totalLabel: { color: colors.text, fontWeight: "700", fontSize: 13 },
  totalValue: { color: colors.text, fontWeight: "700", fontSize: 13, textAlign: "right" },

  linkRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: 1, borderTopColor: colors.borderSoft },
  link: { color: colors.primary, fontWeight: "700", fontSize: 14 },

  empty: { color: colors.textDim, fontSize: 13, padding: 16, textAlign: "center" },
});

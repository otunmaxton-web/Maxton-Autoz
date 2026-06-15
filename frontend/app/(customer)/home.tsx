import { useEffect, useState, useCallback } from "react";
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, RefreshControl, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { api, colors, gradients, formatPrice, DEFAULT_LOCATION } from "@/src/api";
import { useAuth } from "@/src/context/AuthContext";

type Service = { id: string; name: string; category: string; icon: string; base_price: number; eta_min: number; desc: string };

// Clean Ionicons mapping (no photo images)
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
    mechanic: "construct-outline",
    tow: "car-sport-outline",
    tire: "disc-outline",
    battery: "battery-charging-outline",
    rental: "key-outline",
    lockout: "lock-closed-outline",
  };
  return byCat[cat] || "construct-outline";
}

export default function Home() {
  const router = useRouter();
  const { user } = useAuth();
  const [services, setServices] = useState<Service[]>([]);
  const [providers, setProviders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, p] = await Promise.all([
        api.get("/services"),
        api.get(`/providers/nearby?lat=${DEFAULT_LOCATION.lat}&lng=${DEFAULT_LOCATION.lng}`),
      ]);
      setServices(s.data.services);
      setProviders(p.data.providers);
    } catch (e) {}
    setLoading(false);
    setRefreshing(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const emergencyBook = () => router.push({ pathname: "/(customer)/booking", params: { serviceId: "tow_light", emergency: "1" } });

  const onlineCount = providers.length;

  return (
    <SafeAreaView style={styles.c} edges={["top"]} testID="customer-home">
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.textDim} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Clean header — pure white */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.greeting}>Hi, {user?.name?.split(" ")[0] || "Driver"}</Text>
            <View style={styles.locRow}>
              <Ionicons name="location-outline" size={13} color={colors.textDim} />
              <Text style={styles.location}>{DEFAULT_LOCATION.address}</Text>
            </View>
          </View>
          <TouchableOpacity testID="open-vehicles" onPress={() => router.push("/(customer)/vehicles")} style={styles.vehicleBtn}>
            <Ionicons name="car-outline" size={16} color={colors.text} />
            <Text style={styles.vehicleBtnText}>My vehicles</Text>
          </TouchableOpacity>
        </View>

        {/* Status strip — provider availability */}
        <View style={styles.statusStrip}>
          <View style={styles.statusDot} />
          <Text style={styles.statusText}>
            <Text style={{ fontWeight: "800", color: colors.text }}>{onlineCount} pros</Text> online nearby · avg ETA{" "}
            <Text style={{ fontWeight: "800", color: colors.text }}>~15 min</Text>
          </Text>
        </View>

        <View style={{ paddingHorizontal: 20 }}>
          {/* Emergency CTA */}
          <TouchableOpacity testID="emergency-cta" onPress={emergencyBook} activeOpacity={0.85} style={styles.emergencyShadow}>
            <LinearGradient colors={gradients.emergency} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.emergencyBtn}>
              <View style={styles.emergencyIcon}>
                <Ionicons name="warning" size={24} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.emergencyText}>Request emergency tow</Text>
                <Text style={styles.emergencySub}>One-tap rescue · ETA ~15 min</Text>
              </View>
              <Ionicons name="chevron-forward" size={22} color="#fff" />
            </LinearGradient>
          </TouchableOpacity>

          <Text style={styles.sectionTitle}>SERVICES</Text>
          {loading ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
          ) : (
            <View style={styles.grid}>
              {services.map(s => (
                <TouchableOpacity
                  key={s.id}
                  testID={`service-${s.id}`}
                  style={styles.serviceCard}
                  activeOpacity={0.7}
                  onPress={() => router.push({ pathname: "/(customer)/booking", params: { serviceId: s.id } })}
                >
                  <View style={styles.serviceIconWrap}>
                    <Ionicons name={serviceIcon(s.id, s.category)} size={26} color={colors.primary} />
                  </View>
                  <Text style={styles.serviceName} numberOfLines={2}>{s.name}</Text>
                  <Text style={styles.serviceMeta} numberOfLines={1}>From {formatPrice(s.base_price)}</Text>
                  <Text style={styles.serviceEta}>{s.eta_min}m ETA</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* Subtle footer accent */}
          <View style={styles.footer}>
            <Text style={styles.footerText}>24/7 roadside support · Insured providers</Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  greeting: { color: colors.text, fontSize: 24, fontWeight: "800", letterSpacing: -0.5 },
  locRow: { flexDirection: "row", alignItems: "center", marginTop: 4, gap: 4 },
  location: { color: colors.textDim, fontSize: 13 },
  vehicleBtn: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surfaceAlt, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 100, borderWidth: 1, borderColor: colors.border, gap: 6 },
  vehicleBtnText: { color: colors.text, fontSize: 12, fontWeight: "700" },

  statusStrip: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingVertical: 10, marginHorizontal: 20, marginBottom: 16, backgroundColor: colors.surfaceAlt, borderRadius: 10, borderWidth: 1, borderColor: colors.borderSoft, gap: 8 },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success },
  statusText: { color: colors.textDim, fontSize: 12, flex: 1 },

  emergencyShadow: { borderRadius: 16, shadowColor: colors.emergency, shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  emergencyBtn: { flexDirection: "row", alignItems: "center", paddingVertical: 18, paddingHorizontal: 18, borderRadius: 16, gap: 14 },
  emergencyIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" },
  emergencyText: { color: "#fff", fontSize: 16, fontWeight: "800", letterSpacing: 0.2 },
  emergencySub: { color: "rgba(255,255,255,0.85)", fontSize: 12, marginTop: 3, fontWeight: "500" },

  sectionTitle: { color: colors.textDim, fontSize: 11, fontWeight: "800", letterSpacing: 1.6, marginTop: 28, marginBottom: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  serviceCard: { width: "47.5%", backgroundColor: colors.surface, borderRadius: 16, paddingVertical: 18, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.border, alignItems: "flex-start" },
  serviceIconWrap: { width: 48, height: 48, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center", marginBottom: 12 },
  serviceName: { color: colors.text, fontSize: 15, fontWeight: "700", lineHeight: 19 },
  serviceMeta: { color: colors.textDim, fontSize: 12, marginTop: 6 },
  serviceEta: { color: colors.primary, fontSize: 11, fontWeight: "700", marginTop: 4, letterSpacing: 0.3 },

  footer: { marginTop: 32, alignItems: "center" },
  footerText: { color: colors.textMuted, fontSize: 11, letterSpacing: 0.4 },
});

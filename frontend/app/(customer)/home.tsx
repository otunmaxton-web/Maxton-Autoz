import { useEffect, useState, useCallback } from "react";
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, ImageBackground, Image, RefreshControl, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { api, colors, gradients, formatPrice, DEFAULT_LOCATION } from "@/src/api";
import { useAuth } from "@/src/context/AuthContext";

type Service = { id: string; name: string; category: string; icon: string; base_price: number; eta_min: number; desc: string };

export default function Home() {
  const router = useRouter();
  const { user } = useAuth();
  const [services, setServices] = useState<Service[]>([]);
  const [providers, setProviders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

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
  }, []);
  useEffect(() => { load(); }, [load]);

  const emergencyBook = () => router.push({ pathname: "/(customer)/booking", params: { serviceId: "tow_light", emergency: "1" } });

  return (
    <View style={styles.c} testID="customer-home">
      {/* Map mock */}
      <ImageBackground
        source={{ uri: "https://images.unsplash.com/photo-1604357209793-fca5dca89f97?w=1200&q=80" }}
        style={styles.mapBg}
      >
        <LinearGradient colors={["rgba(10,10,12,0.85)", "rgba(10,10,12,0.3)", "rgba(10,10,12,0.95)"]} style={StyleSheet.absoluteFillObject} />
        <SafeAreaView edges={["top"]} style={{ paddingHorizontal: 20, paddingTop: 8 }}>
          <View style={styles.header}>
            <View>
              <Text style={styles.greeting}>Hi, {user?.name?.split(" ")[0] || "Driver"}</Text>
              <Text style={styles.location}>📍 {DEFAULT_LOCATION.address}</Text>
            </View>
            <TouchableOpacity testID="open-vehicles" onPress={() => router.push("/(customer)/vehicles")} style={styles.vehicleBtn}>
              <Text style={styles.vehicleBtnText}>🚗 My Vehicles</Text>
            </TouchableOpacity>
          </View>

          {/* Pulsing provider dots */}
          <View style={styles.providersStrip}>
            <Text style={styles.providersTitle}>NEARBY PROS</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {providers.slice(0, 5).map((p, i) => (
                <View key={i} style={styles.providerPill}>
                  <View style={styles.dot} />
                  <Text style={styles.providerName}>{p.name?.split(" ")[0]}</Text>
                  <Text style={styles.providerEta}>{p.eta_min}m</Text>
                </View>
              ))}
            </ScrollView>
          </View>
        </SafeAreaView>
      </ImageBackground>

      <ScrollView
        style={styles.bottomPanel}
        contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={colors.textDim} />}
      >
        {/* Emergency CTA — gradient + glow */}
        <TouchableOpacity testID="emergency-cta" onPress={emergencyBook} activeOpacity={0.85} style={styles.emergencyShadow}>
          <LinearGradient
            colors={gradients.emergency}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.emergencyBtn}
          >
            <View style={styles.pulseRing} />
            <Text style={styles.emergencyText}>🆘 REQUEST TOWING HELP NOW</Text>
            <Text style={styles.emergencySub}>One-tap rescue · ETA ~15 min</Text>
          </LinearGradient>
        </TouchableOpacity>

        <Text style={styles.sectionTitle}>QUICK SERVICES</Text>
        {loading ? <ActivityIndicator color={colors.primary} /> : (
          <View style={styles.grid}>
            {services.map(s => (
              <TouchableOpacity
                key={s.id}
                testID={`service-${s.id}`}
                style={styles.serviceCard}
                onPress={() => router.push({ pathname: "/(customer)/booking", params: { serviceId: s.id } })}
              >
                <Image source={iconAsset(s.id, s.category)} style={styles.serviceIconImg} resizeMode="cover" />
                <Text style={styles.serviceName}>{s.name}</Text>
                <Text style={styles.servicePrice}>{formatPrice(s.base_price)} · {s.eta_min}m</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function iconAsset(id: string, cat: string) {
  // Map service id (preferred) or category to a bundled illustration
  const byId: any = {
    mechanic: require("@/assets/images/services/mechanic.jpg"),
    tow_light: require("@/assets/images/services/tow_light.jpg"),
    tow_heavy: require("@/assets/images/services/tow_heavy.jpg"),
    tire_change: require("@/assets/images/services/tire_change.jpg"),
    battery_boost: require("@/assets/images/services/battery_boost.jpg"),
    car_rental: require("@/assets/images/services/car_rental.jpg"),
    lockout: require("@/assets/images/services/lockout.jpg"),
  };
  if (byId[id]) return byId[id];
  // Category fallback
  const byCat: any = {
    mechanic: byId.mechanic,
    tow: byId.tow_light,
    tire: byId.tire_change,
    battery: byId.battery_boost,
    rental: byId.car_rental,
    lockout: byId.lockout,
  };
  return byCat[cat] || byId.mechanic;
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  mapBg: { height: 280 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  greeting: { color: colors.onPrimary, fontSize: 22, fontWeight: "800" },
  location: { color: "rgba(255,255,255,0.8)", fontSize: 13, marginTop: 4 },
  vehicleBtn: { backgroundColor: colors.surfaceAlt, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 100, borderWidth: 1, borderColor: colors.border },
  vehicleBtnText: { color: colors.text, fontSize: 12, fontWeight: "700" },
  providersStrip: { marginTop: 16 },
  providersTitle: { color: "rgba(255,255,255,0.6)", fontSize: 10, fontWeight: "700", letterSpacing: 1.5, marginBottom: 8 },
  providerPill: { flexDirection: "row", alignItems: "center", backgroundColor: "rgba(28,28,30,0.85)", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 100, borderWidth: 1, borderColor: colors.border, gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success },
  providerName: { color: colors.onPrimary, fontSize: 12, fontWeight: "700" },
  providerEta: { color: "#7AB8FF", fontSize: 12, fontWeight: "800" },
  bottomPanel: { flex: 1, backgroundColor: colors.bg, marginTop: -24, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  emergencyShadow: { borderRadius: 20, shadowColor: colors.emergency, shadowOpacity: 0.55, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 14 },
  emergencyBtn: { paddingVertical: 26, borderRadius: 20, alignItems: "center", overflow: "hidden" },
  pulseRing: { position: "absolute", width: "100%", height: "100%", borderRadius: 20, borderWidth: 2, borderColor: "rgba(255,255,255,0.3)" },
  emergencyText: { color: colors.onEmergency, fontSize: 18, fontWeight: "900", letterSpacing: 1 },
  emergencySub: { color: "rgba(255,255,255,0.9)", fontSize: 12, marginTop: 4, fontWeight: "500" },
  sectionTitle: { color: colors.textDim, fontSize: 11, fontWeight: "700", letterSpacing: 1.5, marginTop: 28, marginBottom: 14 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  serviceCard: { width: "47.5%", backgroundColor: colors.surface, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: colors.border, minHeight: 180, alignItems: "center" },
  serviceIconImg: { width: 96, height: 96, borderRadius: 16, marginBottom: 10 },
  serviceName: { color: colors.text, fontSize: 15, fontWeight: "700", textAlign: "center" },
  servicePrice: { color: colors.primary, fontSize: 12, fontWeight: "700", marginTop: 4, textAlign: "center" },
});

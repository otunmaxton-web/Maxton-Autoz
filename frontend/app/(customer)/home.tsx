import { useEffect, useState, useCallback } from "react";
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, ImageBackground, RefreshControl, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { api, colors, formatPrice, DEFAULT_LOCATION } from "@/src/api";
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
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor="#fff" />}
      >
        {/* Emergency CTA */}
        <TouchableOpacity testID="emergency-cta" style={styles.emergencyBtn} onPress={emergencyBook} activeOpacity={0.85}>
          <View style={styles.pulseRing} />
          <Text style={styles.emergencyText}>🆘 REQUEST TOWING HELP NOW</Text>
          <Text style={styles.emergencySub}>One-tap rescue · ETA ~15 min</Text>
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
                <Text style={styles.serviceIcon}>{iconFor(s.category)}</Text>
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

function iconFor(cat: string) {
  const map: any = { tow: "🚛", tire: "⚙️", battery: "🔋", rental: "🚙", lockout: "🔑", mechanic: "🔧" };
  return map[cat] || "🛠";
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  mapBg: { height: 280 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  greeting: { color: "#fff", fontSize: 22, fontWeight: "800" },
  location: { color: colors.textDim, fontSize: 13, marginTop: 4 },
  vehicleBtn: { backgroundColor: "rgba(255,255,255,0.1)", paddingHorizontal: 14, paddingVertical: 10, borderRadius: 100, borderWidth: 1, borderColor: colors.border },
  vehicleBtnText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  providersStrip: { marginTop: 16 },
  providersTitle: { color: colors.textDim, fontSize: 10, fontWeight: "700", letterSpacing: 1.5, marginBottom: 8 },
  providerPill: { flexDirection: "row", alignItems: "center", backgroundColor: "rgba(28,28,30,0.85)", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 100, borderWidth: 1, borderColor: colors.border, gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success },
  providerName: { color: "#fff", fontSize: 12, fontWeight: "700" },
  providerEta: { color: colors.primary, fontSize: 12, fontWeight: "800" },
  bottomPanel: { flex: 1, backgroundColor: colors.bg, marginTop: -24, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  emergencyBtn: { backgroundColor: colors.emergency, paddingVertical: 24, borderRadius: 20, alignItems: "center", shadowColor: colors.emergency, shadowOpacity: 0.5, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 12 },
  pulseRing: { position: "absolute", width: "100%", height: "100%", borderRadius: 20, borderWidth: 2, borderColor: "rgba(255,255,255,0.3)" },
  emergencyText: { color: "#fff", fontSize: 18, fontWeight: "900", letterSpacing: 1 },
  emergencySub: { color: "rgba(255,255,255,0.85)", fontSize: 12, marginTop: 4, fontWeight: "500" },
  sectionTitle: { color: colors.textDim, fontSize: 11, fontWeight: "700", letterSpacing: 1.5, marginTop: 28, marginBottom: 14 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  serviceCard: { width: "47.5%", backgroundColor: colors.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.border, minHeight: 110 },
  serviceIcon: { fontSize: 28 },
  serviceName: { color: "#fff", fontSize: 14, fontWeight: "700", marginTop: 10 },
  servicePrice: { color: colors.primary, fontSize: 12, fontWeight: "700", marginTop: 4 },
});

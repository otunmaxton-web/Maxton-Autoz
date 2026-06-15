import { useEffect, useState, useMemo } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Alert, ActivityIndicator } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, colors, gradients, formatPrice, DEFAULT_LOCATION } from "@/src/api";
import { track, FirebaseEvents } from "@/src/analytics";
import { NavHeader } from "@/src/components/NavHeader";
import { LinearGradient } from "expo-linear-gradient";

type SubService = { id: string; name: string; desc: string; price: number; market_low: number; market_high: number; eta_min: number };

export default function Booking() {
  const { serviceId, emergency } = useLocalSearchParams<{ serviceId: string; emergency?: string }>();
  const router = useRouter();
  const [service, setService] = useState<any>(null);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [selectedVehicle, setSelectedVehicle] = useState<string | null>(null);
  const [selectedSub, setSelectedSub] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const [s, v] = await Promise.all([api.get("/services"), api.get("/vehicles")]);
      const svc = s.data.services.find((x: any) => x.id === serviceId);
      setService(svc);
      setVehicles(v.data.vehicles);
      if (v.data.vehicles[0]) setSelectedVehicle(v.data.vehicles[0].vehicle_id);
    })();
  }, [serviceId]);

  const subservices: SubService[] = useMemo(() => service?.subservices || [], [service]);
  const chosenSub = useMemo(() => subservices.find(s => s.id === selectedSub) || null, [subservices, selectedSub]);
  const displayPrice = chosenSub ? chosenSub.price : service?.base_price;
  const displayEta = chosenSub ? chosenSub.eta_min : service?.eta_min;

  const confirm = async () => {
    if (subservices.length > 0 && !selectedSub) {
      Alert.alert("Select a job", "Please choose the type of mechanic job you need.");
      return;
    }
    setBusy(true);
    try {
      const res = await api.post("/bookings", {
        service_id: serviceId,
        sub_service_id: selectedSub || null,
        vehicle_id: selectedVehicle,
        location_lat: DEFAULT_LOCATION.lat,
        location_lng: DEFAULT_LOCATION.lng,
        location_address: DEFAULT_LOCATION.address,
        notes,
        emergency: emergency === "1",
      });
      router.replace({ pathname: "/(customer)/tracking", params: { bookingId: res.data.booking_id } });
      track(FirebaseEvents.BOOKING_CREATED, {
        booking_id: res.data.booking_id,
        service_id: serviceId,
        sub_service_id: selectedSub,
        price_kobo: res.data.price,
        emergency: emergency === "1",
      });
    } catch (e: any) {
      Alert.alert("Booking failed", e?.response?.data?.detail || "Try again");
    }
    setBusy(false);
  };

  if (!service) return <View style={styles.c}><ActivityIndicator color={colors.primary} style={{ marginTop: 80 }} /></View>;

  return (
    <SafeAreaView style={styles.c} testID="booking-screen">
      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <NavHeader />
        <Text style={styles.h1}>{service.name}</Text>
        <Text style={styles.desc}>{service.desc}</Text>

        {subservices.length > 0 && (
          <>
            <Text style={styles.section}>SELECT JOB TYPE</Text>
            <View style={{ gap: 8 }}>
              {subservices.map(sub => {
                const active = selectedSub === sub.id;
                return (
                  <TouchableOpacity
                    key={sub.id}
                    testID={`sub-${sub.id}`}
                    onPress={() => setSelectedSub(sub.id)}
                    activeOpacity={0.85}
                    style={[styles.subRow, active && styles.subRowActive]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.subTitle, active && { color: colors.primary }]} numberOfLines={1}>{sub.name}</Text>
                      <Text style={styles.subDesc} numberOfLines={2}>{sub.desc}</Text>
                      <Text style={styles.subMarket} numberOfLines={1}>
                        Market range: {formatPrice(sub.market_low)} – {formatPrice(sub.market_high)}
                      </Text>
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      <Text style={styles.subPrice}>{formatPrice(sub.price)}</Text>
                      <Text style={styles.subEta}>~{sub.eta_min} min</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </>
        )}

        <View style={styles.priceBox}>
          <View>
            <Text style={styles.priceLabel}>ESTIMATED COST</Text>
            <Text style={styles.priceVal}>{formatPrice(displayPrice)}</Text>
          </View>
          <View>
            <Text style={styles.priceLabel}>ETA</Text>
            <Text style={styles.etaVal}>~{displayEta} min</Text>
          </View>
        </View>

        <Text style={styles.section}>YOUR VEHICLE</Text>
        {vehicles.length === 0 ? (
          <TouchableOpacity testID="add-vehicle-cta" onPress={() => router.push("/(customer)/vehicles")} style={styles.addVehicle}>
            <Text style={{ color: colors.primary, fontWeight: "700" }}>+ Add a vehicle first</Text>
          </TouchableOpacity>
        ) : vehicles.map(v => (
          <TouchableOpacity key={v.vehicle_id} testID={`vehicle-${v.vehicle_id}`} onPress={() => setSelectedVehicle(v.vehicle_id)}
            style={[styles.vehicleCard, selectedVehicle === v.vehicle_id && { borderColor: colors.primary }]}>
            <Text style={styles.vehTitle}>{v.year} {v.make} {v.model}</Text>
            <Text style={styles.vehSub}>{v.plate} · {v.color}</Text>
          </TouchableOpacity>
        ))}

        <Text style={styles.section}>PICKUP LOCATION</Text>
        <View style={styles.locBox}>
          <Text style={{ color: colors.text, fontWeight: "700" }}>📍 {DEFAULT_LOCATION.address}</Text>
          <Text style={{ color: colors.textDim, fontSize: 13, marginTop: 4 }}>GPS auto-detected · {DEFAULT_LOCATION.lat}, {DEFAULT_LOCATION.lng}</Text>
        </View>

        <TouchableOpacity testID="confirm-booking" onPress={confirm} disabled={busy} style={styles.ctaShadow}>
          <LinearGradient colors={gradients.emergency} start={{x:0,y:0}} end={{x:1,y:1}} style={styles.cta}>
            <Text style={styles.ctaText}>{busy ? "BOOKING..." : `CONFIRM · ${formatPrice(displayPrice)}`}</Text>
          </LinearGradient>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  h1: { color: colors.text, fontSize: 28, fontWeight: "800", marginTop: 16 },
  desc: { color: colors.textDim, fontSize: 15, marginTop: 8 },
  priceBox: { flexDirection: "row", justifyContent: "space-between", backgroundColor: colors.surface, padding: 20, borderRadius: 16, marginTop: 20, borderWidth: 1, borderColor: colors.border },
  priceLabel: { color: colors.textDim, fontSize: 10, fontWeight: "700", letterSpacing: 1.2 },
  priceVal: { color: colors.primary, fontSize: 28, fontWeight: "900", marginTop: 4 },
  etaVal: { color: colors.warning, fontSize: 28, fontWeight: "900", marginTop: 4 },
  section: { color: colors.textDim, fontSize: 11, fontWeight: "700", letterSpacing: 1.5, marginTop: 24, marginBottom: 10 },
  subRow: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border, gap: 12 },
  subRowActive: { borderColor: colors.primary, borderWidth: 2, backgroundColor: colors.primarySoft },
  subGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  subTile: { width: "47.5%", backgroundColor: colors.surface, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.border, minHeight: 138 },
  subTileActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft, borderWidth: 2 },
  subTileFooter: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: 10 },
  subCard: { flexDirection: "row", backgroundColor: colors.bg, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border, marginBottom: 8, alignItems: "center" },
  subTitle: { color: colors.text, fontSize: 15, fontWeight: "800" },
  subDesc: { color: colors.textDim, fontSize: 12, marginTop: 4, lineHeight: 16 },
  subMarket: { color: colors.textMuted, fontSize: 11, marginTop: 6, fontWeight: "500" },
  subPrice: { color: colors.primary, fontSize: 17, fontWeight: "900" },
  subEta: { color: colors.textDim, fontSize: 11, fontWeight: "700", marginTop: 2 },
  vehicleCard: { backgroundColor: colors.surface, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border, marginBottom: 8 },
  vehTitle: { color: colors.text, fontSize: 15, fontWeight: "700" },
  vehSub: { color: colors.textDim, fontSize: 13, marginTop: 2 },
  addVehicle: { padding: 16, borderRadius: 12, borderWidth: 1, borderColor: colors.border, borderStyle: "dashed", alignItems: "center" },
  locBox: { backgroundColor: colors.surface, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  cta: { height: 60, borderRadius: 100, alignItems: "center", justifyContent: "center" },
  ctaShadow: { borderRadius: 100, marginTop: 32, shadowColor: colors.emergency, shadowOpacity: 0.5, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 12 },
  ctaText: { color: colors.onPrimary, fontWeight: "900", fontSize: 16, letterSpacing: 1.2 },
});

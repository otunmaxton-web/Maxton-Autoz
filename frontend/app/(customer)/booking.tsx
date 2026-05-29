import { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Alert, ActivityIndicator } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, colors, formatPrice, DEFAULT_LOCATION } from "@/src/api";
import { track, FirebaseEvents } from "@/src/analytics";
import { NavHeader } from "@/src/components/NavHeader";

export default function Booking() {
  const { serviceId, emergency } = useLocalSearchParams<{ serviceId: string; emergency?: string }>();
  const router = useRouter();
  const [service, setService] = useState<any>(null);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [selectedVehicle, setSelectedVehicle] = useState<string | null>(null);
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

  const confirm = async () => {
    setBusy(true);
    try {
      const res = await api.post("/bookings", {
        service_id: serviceId,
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
        <TouchableOpacity onPress={() => router.back()} testID="booking-back"><Text style={{ color: colors.primary, fontSize: 16 }}>← Back</Text></TouchableOpacity>
        <Text style={styles.h1}>{service.name}</Text>
        <Text style={styles.desc}>{service.desc}</Text>

        <View style={styles.priceBox}>
          <View>
            <Text style={styles.priceLabel}>ESTIMATED COST</Text>
            <Text style={styles.priceVal}>{formatPrice(service.base_price)}</Text>
          </View>
          <View>
            <Text style={styles.priceLabel}>ETA</Text>
            <Text style={styles.etaVal}>~{service.eta_min} min</Text>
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
          <Text style={{ color: "#fff", fontWeight: "700" }}>📍 {DEFAULT_LOCATION.address}</Text>
          <Text style={{ color: colors.textDim, fontSize: 13, marginTop: 4 }}>GPS auto-detected · {DEFAULT_LOCATION.lat}, {DEFAULT_LOCATION.lng}</Text>
        </View>

        <TouchableOpacity testID="confirm-booking" style={styles.cta} onPress={confirm} disabled={busy}>
          <Text style={styles.ctaText}>{busy ? "BOOKING..." : `CONFIRM · ${formatPrice(service.base_price)}`}</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  h1: { color: "#fff", fontSize: 28, fontWeight: "800", marginTop: 16 },
  desc: { color: colors.textDim, fontSize: 15, marginTop: 8 },
  priceBox: { flexDirection: "row", justifyContent: "space-between", backgroundColor: colors.surface, padding: 20, borderRadius: 16, marginTop: 20, borderWidth: 1, borderColor: colors.border },
  priceLabel: { color: colors.textDim, fontSize: 10, fontWeight: "700", letterSpacing: 1.2 },
  priceVal: { color: colors.primary, fontSize: 28, fontWeight: "900", marginTop: 4 },
  etaVal: { color: colors.warning, fontSize: 28, fontWeight: "900", marginTop: 4 },
  section: { color: colors.textDim, fontSize: 11, fontWeight: "700", letterSpacing: 1.5, marginTop: 24, marginBottom: 10 },
  vehicleCard: { backgroundColor: colors.surface, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border, marginBottom: 8 },
  vehTitle: { color: "#fff", fontSize: 15, fontWeight: "700" },
  vehSub: { color: colors.textDim, fontSize: 13, marginTop: 2 },
  addVehicle: { padding: 16, borderRadius: 12, borderWidth: 1, borderColor: colors.border, borderStyle: "dashed", alignItems: "center" },
  locBox: { backgroundColor: colors.surface, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  cta: { backgroundColor: colors.emergency, height: 60, borderRadius: 100, alignItems: "center", justifyContent: "center", marginTop: 32 },
  ctaText: { color: "#fff", fontWeight: "900", fontSize: 16, letterSpacing: 1.2 },
});

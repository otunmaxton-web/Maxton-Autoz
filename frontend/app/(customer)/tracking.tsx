import { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ImageBackground, Alert, ActivityIndicator, Linking, Platform } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import * as WebBrowser from "expo-web-browser";
import { api, colors, formatPrice } from "@/src/api";

export default function Tracking() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const router = useRouter();
  const [bkg, setBkg] = useState<any>(null);
  const [eta, setEta] = useState(0);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      const res = await api.get(`/bookings/${bookingId}`);
      if (mounted) {
        setBkg(res.data);
        setEta(res.data.eta_min || 0);
      }
    };
    load();
    const i = setInterval(load, 8000);
    const etaTimer = setInterval(() => setEta(p => Math.max(0, p - 1)), 60000);
    return () => { mounted = false; clearInterval(i); clearInterval(etaTimer); };
  }, [bookingId]);

  const pay = async () => {
    try {
      const res = await api.post("/payments/create-checkout", { booking_id: bookingId, amount: bkg.price });
      const url = res.data.checkout_url;
      if (Platform.OS === "web") {
        if (typeof window !== "undefined") window.location.href = url;
      } else {
        await WebBrowser.openBrowserAsync(url);
      }
    } catch (e: any) {
      Alert.alert("Payment failed", e?.response?.data?.detail || "Try again");
    }
  };

  const cancel = async () => {
    Alert.alert("Cancel?", "Cancel this rescue request?", [
      { text: "No" },
      { text: "Yes", style: "destructive", onPress: async () => {
        await api.post(`/bookings/${bookingId}/cancel`);
        router.replace("/(customer)/home");
      }}
    ]);
  };

  if (!bkg) return <View style={styles.c}><ActivityIndicator color={colors.primary} style={{ marginTop: 80 }} /></View>;

  return (
    <View style={styles.c} testID="tracking-screen">
      <ImageBackground source={{ uri: "https://images.unsplash.com/photo-1604357209793-fca5dca89f97?w=1200&q=80" }} style={styles.map}>
        <LinearGradient colors={["rgba(10,10,12,0.5)", "transparent"]} style={StyleSheet.absoluteFillObject} />
        <SafeAreaView edges={["top"]} style={{ padding: 16 }}>
          <TouchableOpacity onPress={() => router.replace("/(customer)/home")} style={styles.backBtn} testID="tracking-back">
            <Text style={{ color: colors.text, fontWeight: "700" }}>← Home</Text>
          </TouchableOpacity>
          <View style={styles.routeMark}>
            <View style={[styles.pin, { backgroundColor: colors.emergency }]} />
            <View style={styles.routeLine} />
            <View style={[styles.pin, { backgroundColor: colors.primary }]} />
          </View>
        </SafeAreaView>
      </ImageBackground>

      <View style={styles.sheet}>
        <View style={styles.handle} />
        <Text style={styles.status}>{bkg.status === "completed" ? "✅ COMPLETED" : bkg.status === "arrived" ? "🚀 ARRIVED" : "🛻 ON THE WAY"}</Text>
        <Text style={styles.eta}>{eta} min</Text>
        <Text style={styles.etaSub}>{bkg.provider_name || "Finding nearest pro..."} · {bkg.service_name}</Text>

        <View style={styles.providerRow}>
          <View style={styles.avatar}><Text style={{ color: colors.text, fontWeight: "800" }}>{(bkg.provider_name || "M").charAt(0)}</Text></View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={{ color: colors.text, fontWeight: "700", fontSize: 16 }}>{bkg.provider_name || "Assigning..."}</Text>
            <Text style={{ color: colors.textDim, fontSize: 13 }}>⭐ 4.9 · Verified Pro</Text>
          </View>
          <TouchableOpacity testID="call-pro" style={styles.iconBtn} onPress={() => Linking.openURL("tel:5550101")}>
            <Text style={{ fontSize: 18 }}>📞</Text>
          </TouchableOpacity>
        </View>

        <View style={{ flexDirection: "row", gap: 12, marginTop: 16 }}>
          <TouchableOpacity testID="cancel-booking" style={[styles.actionBtn, { backgroundColor: colors.surface, borderColor: colors.emergency, borderWidth: 1 }]} onPress={cancel}>
            <Text style={{ color: colors.emergency, fontWeight: "800" }}>CANCEL</Text>
          </TouchableOpacity>
          <TouchableOpacity testID="pay-now" style={[styles.actionBtn, { backgroundColor: colors.primary }]} onPress={pay}>
            <Text style={{ color: colors.text, fontWeight: "800" }}>PAY {formatPrice(bkg.price)}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.invoiceBox}>
          <Text style={{ color: colors.textDim, fontSize: 12, fontWeight: "700", letterSpacing: 1.2 }}>BOOKING #{bkg.booking_id?.slice(-6).toUpperCase()}</Text>
          <Text style={{ color: colors.text, marginTop: 6 }}>{bkg.location?.address}</Text>
          {bkg.payment_status === "paid" && <Text style={{ color: colors.success, marginTop: 6, fontWeight: "700" }}>✓ Paid</Text>}
        </View>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  map: { height: 320 },
  backBtn: { backgroundColor: "rgba(28,28,30,0.85)", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 100, alignSelf: "flex-start", borderWidth: 1, borderColor: colors.border },
  routeMark: { flexDirection: "row", alignItems: "center", alignSelf: "center", marginTop: 60 },
  pin: { width: 18, height: 18, borderRadius: 9, borderWidth: 3, borderColor: "#fff" },
  routeLine: { width: 180, height: 3, backgroundColor: colors.primary },
  sheet: { flex: 1, backgroundColor: colors.bg, marginTop: -24, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24 },
  handle: { width: 48, height: 4, backgroundColor: colors.border, alignSelf: "center", borderRadius: 2, marginBottom: 20 },
  status: { color: colors.primary, fontSize: 12, fontWeight: "800", letterSpacing: 1.5, textAlign: "center" },
  eta: { color: colors.text, fontSize: 64, fontWeight: "900", textAlign: "center", letterSpacing: -3 },
  etaSub: { color: colors.textDim, fontSize: 14, textAlign: "center", marginBottom: 16 },
  providerRow: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.border },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  iconBtn: { backgroundColor: colors.bg, padding: 12, borderRadius: 100, borderWidth: 1, borderColor: colors.border },
  actionBtn: { flex: 1, height: 52, borderRadius: 100, alignItems: "center", justifyContent: "center" },
  invoiceBox: { backgroundColor: colors.surface, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border, marginTop: 16 },
});

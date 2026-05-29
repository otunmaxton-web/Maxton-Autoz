import { View, Text, TouchableOpacity, ImageBackground, StyleSheet, StatusBar as RNStatusBar } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { colors } from "@/src/api";

export default function Onboarding() {
  const router = useRouter();
  return (
    <ImageBackground
      source={{ uri: "https://images.pexels.com/photos/4488657/pexels-photo-4488657.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=1600&w=940" }}
      style={styles.bg}
      testID="onboarding-screen"
    >
      <View style={styles.brighten} />
      <LinearGradient colors={["transparent", "rgba(10,10,12,0.55)", "#0A0A0C"]} style={styles.overlay} />
      <View style={styles.content}>
        <Text style={styles.brand}>MAXTON</Text>
        <Text style={styles.brandSub}>AUTOZ</Text>
        <Text style={styles.tagline}>Stranded? We&apos;re on our way.</Text>
        <Text style={styles.desc}>Premium roadside rescue & on-demand mechanics, available 24/7. Track your help in real-time.</Text>
        <TouchableOpacity testID="onboarding-cta" style={styles.cta} onPress={() => router.push("/(auth)/login")}>
          <Text style={styles.ctaText}>GET STARTED</Text>
        </TouchableOpacity>
        <TouchableOpacity testID="onboarding-signup" onPress={() => router.push("/(auth)/signup")} style={{ marginTop: 16 }}>
          <Text style={styles.subText}>New here? <Text style={{ color: colors.primary }}>Create account</Text></Text>
        </TouchableOpacity>
      </View>
    </ImageBackground>
  );
}
const styles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: colors.bg },
  brighten: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(255,255,255,0.32)" },
  overlay: { ...StyleSheet.absoluteFillObject },
  content: { flex: 1, justifyContent: "flex-end", padding: 24, paddingBottom: 56, paddingTop: (RNStatusBar.currentHeight || 50) + 20 },
  brand: { color: colors.text, fontSize: 44, fontWeight: "900", letterSpacing: -2 },
  brandSub: { color: colors.primary, fontSize: 28, fontWeight: "700", letterSpacing: 8, marginTop: -4 },
  tagline: { color: colors.text, fontSize: 28, fontWeight: "800", marginTop: 24, lineHeight: 34 },
  desc: { color: colors.textDim, fontSize: 16, lineHeight: 24, marginTop: 12 },
  cta: { backgroundColor: colors.primary, height: 60, borderRadius: 100, alignItems: "center", justifyContent: "center", marginTop: 32 },
  ctaText: { color: "#fff", fontWeight: "800", fontSize: 16, letterSpacing: 1.2 },
  subText: { color: colors.textDim, fontSize: 14, textAlign: "center" },
});

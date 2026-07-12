import { View, Text, TouchableOpacity, ImageBackground, StyleSheet, StatusBar as RNStatusBar } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { colors, gradients } from "@/src/api";

export default function Onboarding() {
  const router = useRouter();
  return (
    <ImageBackground
      source={{ uri: "https://static.prod-images.emergentagent.com/jobs/d17c5671-4825-4ad1-b714-c2bb57a54c33/images/1b03a7b63c0e10e2391cdde3854adad5fe386c038634cbd9e9750a319d58dfe3.png" }}
      style={styles.bg}
      resizeMode="cover"
      testID="onboarding-screen"
    >
      <LinearGradient colors={["transparent", "rgba(10,10,12,0.6)", "#0A0A0C"]} style={styles.overlay} />
      <View style={styles.content}>
        <Text style={styles.brand}>MAXTON</Text>
        <Text style={styles.brandSub}>AUTOZ</Text>
        <Text style={styles.tagline}>Stranded? We&apos;re on our way.</Text>
        <Text style={styles.desc}>Premium roadside rescue & on-demand mechanics, available 24/7. Track your help in real-time.</Text>
        <TouchableOpacity testID="onboarding-cta" onPress={() => router.push("/(auth)/login")} style={styles.ctaShadow}>
          <LinearGradient colors={gradients.primary} start={{x:0,y:0}} end={{x:1,y:1}} style={styles.cta}>
            <Text style={styles.ctaText}>GET STARTED</Text>
          </LinearGradient>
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
  overlay: { ...StyleSheet.absoluteFillObject },
  content: { flex: 1, justifyContent: "flex-end", padding: 24, paddingBottom: 56, paddingTop: (RNStatusBar.currentHeight || 50) + 20 },
  brand: { color: "#FFFFFF", fontSize: 44, fontWeight: "900", letterSpacing: -2 },
  brandSub: { color: "#FFFFFF", fontSize: 28, fontWeight: "700", letterSpacing: 8, marginTop: -4, opacity: 0.85 },
  tagline: { color: "#FFFFFF", fontSize: 28, fontWeight: "800", marginTop: 24, lineHeight: 34 },
  desc: { color: "rgba(255,255,255,0.78)", fontSize: 16, lineHeight: 24, marginTop: 12 },
  cta: { height: 60, borderRadius: 100, alignItems: "center", justifyContent: "center" },
  ctaShadow: { marginTop: 32, borderRadius: 100, shadowColor: colors.primary, shadowOpacity: 0.5, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 12 },
  ctaText: { color: colors.onPrimary, fontWeight: "800", fontSize: 16, letterSpacing: 1.2 },
  subText: { color: "rgba(255,255,255,0.78)", fontSize: 14, textAlign: "center" },
});

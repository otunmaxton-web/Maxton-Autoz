import { View, Text, TouchableOpacity, Image, StyleSheet, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { colors } from "@/src/api";

export default function Onboarding() {
  const router = useRouter();
  const { height } = useWindowDimensions();
  const imgH = Math.round(height * 0.62);
  return (
    <View style={styles.bg} testID="onboarding-screen">
      <View style={[styles.imageWrap, { height: imgH }]}>
        <Image
          source={require("@/assets/images/onboarding-hero.jpg")}
          style={StyleSheet.absoluteFillObject}
          resizeMode="cover"
        />
        <LinearGradient
          pointerEvents="none"
          colors={["rgba(10,10,12,0.25)", "rgba(10,10,12,0.0)", "rgba(10,10,12,0.0)", "#0A0A0C"]}
          locations={[0, 0.15, 0.8, 1]}
          style={StyleSheet.absoluteFillObject}
        />
      </View>
      <View style={styles.content}>
        <Text style={styles.brand}>MAXTON</Text>
        <Text style={styles.brandSub}>AUTOZ</Text>
        <Text style={styles.tagline}>Stranded? We&apos;re on our way.</Text>
        <Text style={styles.desc}>Premium roadside rescue & on-demand mechanics, available 24/7. Track your help in real-time.</Text>
        <TouchableOpacity testID="onboarding-cta" style={styles.cta} onPress={() => router.push("/(auth)/login")}>
          <Text style={styles.ctaText}>GET STARTED</Text>
        </TouchableOpacity>
        <TouchableOpacity testID="onboarding-signup" onPress={() => router.push("/(auth)/signup")} style={{ marginTop: 12 }}>
          <Text style={styles.subText}>New here? <Text style={{ color: colors.primary }}>Create account</Text></Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: colors.bg },
  imageWrap: { width: "100%", backgroundColor: "#000", overflow: "hidden" },
  content: { flex: 1, justifyContent: "flex-end", padding: 24, paddingBottom: 48, paddingTop: 6, backgroundColor: colors.bg },
  brand: { color: colors.text, fontSize: 42, fontWeight: "900", letterSpacing: -2 },
  brandSub: { color: colors.primary, fontSize: 26, fontWeight: "700", letterSpacing: 8, marginTop: -4 },
  tagline: { color: colors.text, fontSize: 24, fontWeight: "800", marginTop: 16, lineHeight: 30 },
  desc: { color: colors.textDim, fontSize: 15, lineHeight: 22, marginTop: 10 },
  cta: { backgroundColor: colors.primary, height: 58, borderRadius: 100, alignItems: "center", justifyContent: "center", marginTop: 22 },
  ctaText: { color: "#fff", fontWeight: "800", fontSize: 16, letterSpacing: 1.2 },
  subText: { color: colors.textDim, fontSize: 14, textAlign: "center" },
});

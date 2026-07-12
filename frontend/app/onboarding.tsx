import { View, Text, TouchableOpacity, ImageBackground, StyleSheet, StatusBar as RNStatusBar, ScrollView, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";

// MAXTON AUTOZ brand palette (locked, does not follow the theme toggle).
const NAVY = "#0A1220";
const GOLD = "#E7C36A"; // premium gold accent
const WHITE = "#FFFFFF";

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

const SERVICES: { icon: IoniconName; label: string }[] = [
  { icon: "construct", label: "Mobile Mechanic" },
  { icon: "car-sport", label: "Roadside Assistance" },
  { icon: "battery-charging", label: "Battery Boost" },
  { icon: "lock-closed", label: "Lockout Assistance" },
  { icon: "flame", label: "Fuel Delivery" },
  { icon: "business", label: "Fleet Services" },
];

const TRUST: { icon: IoniconName; label: string }[] = [
  { icon: "time", label: "24/7 Support" },
  { icon: "shield-checkmark", label: "Verified Pros" },
  { icon: "flash", label: "Fast Response" },
];

export default function Onboarding() {
  const router = useRouter();
  const { height: winH } = useWindowDimensions();
  // Reserve ~40% of viewport before the brand text so the hero photo is the
  // dominant visual element. Clamped so it stays sensible on small handsets
  // and does not push CTAs off screen on tall handsets.
  const heroSpacer = Math.max(280, Math.min(420, Math.round(winH * 0.42)));

  const goLogin = (role?: "customer" | "provider") =>
    router.push({ pathname: "/(auth)/login", params: role ? { role } : {} });
  const goSignup = (role?: "customer" | "provider") =>
    router.push({ pathname: "/(auth)/signup", params: role ? { role } : {} });

  return (
    <View style={styles.root} testID="onboarding-screen">
      <RNStatusBar barStyle="light-content" />
      <ImageBackground
        source={require("../assets/images/onboarding-hero.jpg")}
        style={styles.bg}
        imageStyle={styles.bgImage}
        resizeMode="cover"
      >
        {/* Two-stop gradient: transparent at top so the car is visible,
            deep navy at the bottom so text stays legible. */}
        <LinearGradient
          colors={[
            "rgba(10,18,32,0.05)",
            "rgba(10,18,32,0.25)",
            "rgba(10,18,32,0.85)",
            NAVY,
          ]}
          locations={[0, 0.35, 0.62, 0.82]}
          style={StyleSheet.absoluteFill}
        />

        <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
          <ScrollView
            contentContainerStyle={styles.scroll}
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            {/* Hero spacer keeps the sports car banner visible at the top. */}
            <View style={{ height: heroSpacer }} pointerEvents="none" />

            {/* Brand block */}
            <View style={styles.brandBlock}>
              <Text style={styles.brand}>MAXTON</Text>
              <View style={styles.autozRow}>
                <View style={styles.goldTick} />
                <Text style={styles.brandSub}>AUTOZ</Text>
                <View style={styles.goldTick} />
              </View>
              <Text style={styles.tagline}>Stranded? We&apos;re on our way.</Text>
              <Text style={styles.desc}>
                Premium roadside rescue &amp; on-demand mechanics, available 24/7.
                Track your help in real-time.
              </Text>
            </View>

            {/* Service capabilities */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsRow}
              style={{ marginTop: 20 }}
            >
              {SERVICES.map((s) => (
                <View key={s.label} style={styles.chip}>
                  <Ionicons name={s.icon} size={13} color={GOLD} />
                  <Text style={styles.chipText}>{s.label}</Text>
                </View>
              ))}
            </ScrollView>

            {/* Trust row */}
            <View style={styles.trustRow}>
              {TRUST.map((t) => (
                <View key={t.label} style={styles.trustItem}>
                  <Ionicons name={t.icon} size={16} color={GOLD} />
                  <Text style={styles.trustText}>{t.label}</Text>
                </View>
              ))}
            </View>

            {/* Primary CTAs */}
            <TouchableOpacity
              testID="onboarding-login"
              onPress={() => goLogin()}
              style={styles.primaryShadow}
              activeOpacity={0.92}
            >
              <LinearGradient
                colors={["#3358E6", "#1E3AAF"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.primaryCta}
              >
                <Text style={styles.primaryCtaText}>LOGIN</Text>
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity
              testID="onboarding-signup"
              onPress={() => goSignup()}
              style={styles.secondaryCta}
              activeOpacity={0.85}
            >
              <Text style={styles.secondaryCtaText}>CREATE ACCOUNT</Text>
            </TouchableOpacity>

            {/* Divider */}
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>OR CONTINUE AS</Text>
              <View style={styles.dividerLine} />
            </View>

            {/* Role continuation */}
            <View style={styles.roleGrid}>
              <TouchableOpacity
                testID="continue-as-customer"
                onPress={() => goLogin("customer")}
                style={styles.roleCard}
                activeOpacity={0.85}
              >
                <View style={styles.roleIconWrap}>
                  <Ionicons name="person" size={22} color={GOLD} />
                </View>
                <Text style={styles.roleTitle}>Customer</Text>
                <Text style={styles.roleHint}>Book a rescue</Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="continue-as-provider"
                onPress={() => goLogin("provider")}
                style={styles.roleCard}
                activeOpacity={0.85}
              >
                <View style={styles.roleIconWrap}>
                  <Ionicons name="construct" size={22} color={GOLD} />
                </View>
                <Text style={styles.roleTitle}>Service Pro</Text>
                <Text style={styles.roleHint}>Accept jobs</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.footer}>
              By continuing you agree to Maxton Autoz&apos;s Terms &amp; Privacy Policy.
            </Text>
          </ScrollView>
        </SafeAreaView>
      </ImageBackground>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: NAVY },
  bg: { flex: 1, backgroundColor: NAVY },
  // Anchor the hero photo to the top so the car sits high in the frame.
  bgImage: { top: 0, height: "70%", resizeMode: "cover" },
  scroll: { paddingHorizontal: 24, paddingBottom: 32 },

  // Brand block
  brandBlock: { marginTop: 8 },
  brand: {
    color: WHITE,
    fontSize: 44,
    fontWeight: "900",
    letterSpacing: -1.5,
    lineHeight: 46,
  },
  autozRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 2,
    gap: 10,
  },
  brandSub: {
    color: WHITE,
    fontSize: 20,
    fontWeight: "700",
    letterSpacing: 10,
    opacity: 0.92,
  },
  goldTick: {
    width: 18,
    height: 2,
    backgroundColor: GOLD,
    borderRadius: 2,
  },
  tagline: {
    color: WHITE,
    fontSize: 26,
    fontWeight: "800",
    marginTop: 18,
    lineHeight: 32,
    letterSpacing: -0.3,
  },
  desc: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 15,
    lineHeight: 22,
    marginTop: 10,
  },

  // Service chips
  chipsRow: { gap: 8, paddingRight: 24 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: "rgba(231,195,106,0.35)",
    backgroundColor: "rgba(231,195,106,0.08)",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 100,
  },
  chipText: {
    color: WHITE,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.3,
  },

  // Trust
  trustRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 22,
    paddingHorizontal: 4,
  },
  trustItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  trustText: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.4,
  },

  // Primary CTA (Login)
  primaryShadow: {
    marginTop: 24,
    borderRadius: 100,
    shadowColor: "#3358E6",
    shadowOpacity: 0.55,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
  },
  primaryCta: {
    height: 58,
    borderRadius: 100,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryCtaText: {
    color: WHITE,
    fontWeight: "800",
    fontSize: 15,
    letterSpacing: 1.6,
  },

  // Secondary CTA (Create account)
  secondaryCta: {
    marginTop: 12,
    height: 56,
    borderRadius: 100,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.2,
    borderColor: "rgba(255,255,255,0.35)",
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  secondaryCtaText: {
    color: WHITE,
    fontWeight: "800",
    fontSize: 14,
    letterSpacing: 1.4,
  },

  // Divider
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 22,
    marginBottom: 14,
    gap: 10,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: "rgba(255,255,255,0.15)" },
  dividerText: {
    color: "rgba(255,255,255,0.65)",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.8,
  },

  // Role selector
  roleGrid: {
    flexDirection: "row",
    gap: 12,
  },
  roleCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: "rgba(231,195,106,0.35)",
    backgroundColor: "rgba(255,255,255,0.04)",
    borderRadius: 16,
    padding: 14,
    alignItems: "flex-start",
    gap: 6,
  },
  roleIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(231,195,106,0.12)",
    borderWidth: 1,
    borderColor: "rgba(231,195,106,0.35)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  roleTitle: {
    color: WHITE,
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  roleHint: {
    color: "rgba(255,255,255,0.65)",
    fontSize: 12,
    fontWeight: "600",
  },

  footer: {
    marginTop: 18,
    color: "rgba(255,255,255,0.5)",
    fontSize: 11,
    textAlign: "center",
    lineHeight: 16,
  },
});

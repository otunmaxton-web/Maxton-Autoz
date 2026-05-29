import { useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Share, Alert, Platform } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import QRCode from "react-native-qrcode-svg";
import * as Clipboard from "expo-clipboard";
import { colors } from "@/src/api";

const PACKAGE_ID = "com.maxton.autoz";
const PLAY_STORE_URL = `https://play.google.com/store/apps/details?id=${PACKAGE_ID}`;
const APP_STORE_URL = "https://apps.apple.com/app/maxton-autoz/id0000000000"; // Update when published
const PREVIEW_URL = process.env.EXPO_PUBLIC_BACKEND_URL || "https://emergency-garage.preview.emergentagent.com";

type Tab = "play" | "ios" | "preview";

export default function Share_() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("play");

  const urls: Record<Tab, { url: string; label: string; logo: string; bg: string }> = {
    play: { url: PLAY_STORE_URL, label: "Google Play Store", logo: "▶", bg: "#34C759" },
    ios: { url: APP_STORE_URL, label: "Apple App Store", logo: "", bg: "#FFFFFF" },
    preview: { url: PREVIEW_URL, label: "Web Preview", logo: "🌐", bg: "#007AFF" },
  };
  const current = urls[tab];

  const copy = async () => {
    await Clipboard.setStringAsync(current.url);
    Alert.alert("Copied", "Link copied to clipboard");
  };

  const share = async () => {
    try {
      await Share.share({
        message: `🆘 Need roadside help in Lagos? Download Maxton Autoz — towing, tire change, battery boost, and mobile mechanics, 24/7.\n\n${current.url}`,
        title: "Maxton Autoz",
        url: Platform.OS === "ios" ? current.url : undefined,
      });
    } catch {}
  };

  return (
    <SafeAreaView style={styles.c} testID="share-screen">
      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <TouchableOpacity onPress={() => router.back()} testID="share-back"><Text style={{ color: colors.primary, fontSize: 16 }}>← Back</Text></TouchableOpacity>
        <Text style={styles.h1}>Share Maxton Autoz</Text>
        <Text style={styles.sub}>Scan the QR or share the link — invite friends to one-tap rescue.</Text>

        {/* Tabs */}
        <View style={styles.tabs}>
          {(["play", "ios", "preview"] as Tab[]).map(t => (
            <TouchableOpacity key={t} testID={`tab-${t}`} onPress={() => setTab(t)} style={[styles.tab, tab === t && styles.tabActive]}>
              <Text style={[styles.tabText, tab === t && { color: "#fff" }]}>
                {t === "play" ? "Play Store" : t === "ios" ? "App Store" : "Web"}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* QR card */}
        <View style={styles.qrCard}>
          <View style={[styles.storeChip, { backgroundColor: current.bg }]}>
            <Text style={{ color: tab === "ios" ? "#000" : "#fff", fontSize: 16, fontWeight: "900" }}>
              {tab === "play" ? "▶  GOOGLE PLAY" : tab === "ios" ? "  APP STORE" : "🌐  WEB PREVIEW"}
            </Text>
          </View>
          <View style={styles.qrBox}>
            <QRCode
              value={current.url}
              size={220}
              backgroundColor="#fff"
              color="#0A0A0C"
              logoBackgroundColor="transparent"
            />
          </View>
          <Text style={styles.urlText} numberOfLines={2}>{current.url}</Text>
          <Text style={styles.helper}>{current.label}</Text>
        </View>

        {tab === "play" && (
          <View style={styles.banner}>
            <Text style={styles.bannerTitle}>📦 Pre-launch ready</Text>
            <Text style={styles.bannerText}>
              Android package: <Text style={{ color: colors.primary }}>{PACKAGE_ID}</Text>{"\n"}
              This QR works the moment your app is published to Play Store.
              No re-printing needed for marketing materials.
            </Text>
          </View>
        )}

        <View style={{ flexDirection: "row", gap: 12, marginTop: 16 }}>
          <TouchableOpacity testID="copy-link" style={[styles.btn, { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }]} onPress={copy}>
            <Text style={{ color: "#fff", fontWeight: "800" }}>📋 COPY LINK</Text>
          </TouchableOpacity>
          <TouchableOpacity testID="share-link" style={[styles.btn, { backgroundColor: colors.primary }]} onPress={share}>
            <Text style={{ color: "#fff", fontWeight: "800" }}>↗ SHARE</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.tipBox}>
          <Text style={{ color: colors.warning, fontWeight: "800", fontSize: 12, letterSpacing: 1 }}>💡 MARKETING TIP</Text>
          <Text style={{ color: "#fff", fontSize: 14, marginTop: 6 }}>
            Print this QR on stickers for tow trucks, mechanic vans, and gas station partners across Lagos. Drivers scan to install while they wait.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  h1: { color: "#fff", fontSize: 28, fontWeight: "900", marginTop: 16 },
  sub: { color: colors.textDim, fontSize: 14, marginTop: 6, marginBottom: 20 },
  tabs: { flexDirection: "row", backgroundColor: colors.surface, padding: 4, borderRadius: 12, borderWidth: 1, borderColor: colors.border, marginBottom: 16 },
  tab: { flex: 1, paddingVertical: 10, alignItems: "center", borderRadius: 8 },
  tabActive: { backgroundColor: colors.primary },
  tabText: { color: colors.textDim, fontWeight: "700", fontSize: 12 },
  qrCard: { backgroundColor: colors.surface, borderRadius: 24, padding: 20, alignItems: "center", borderWidth: 1, borderColor: colors.border },
  storeChip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 100, marginBottom: 16 },
  qrBox: { backgroundColor: "#fff", padding: 16, borderRadius: 18 },
  urlText: { color: colors.textDim, fontSize: 12, marginTop: 14, textAlign: "center", paddingHorizontal: 12 },
  helper: { color: colors.primary, fontSize: 13, fontWeight: "700", marginTop: 4 },
  banner: { backgroundColor: colors.bg, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border, marginTop: 14 },
  bannerTitle: { color: "#fff", fontWeight: "800", fontSize: 14 },
  bannerText: { color: colors.textDim, fontSize: 13, marginTop: 6, lineHeight: 19 },
  btn: { flex: 1, height: 52, borderRadius: 100, alignItems: "center", justifyContent: "center" },
  tipBox: { marginTop: 24, padding: 16, borderRadius: 16, borderLeftWidth: 4, borderLeftColor: colors.warning, backgroundColor: colors.surface },
});

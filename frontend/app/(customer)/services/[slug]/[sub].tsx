import { useEffect, useState, useCallback } from "react";
import {
  View, Text, TouchableOpacity, ScrollView, StyleSheet, RefreshControl,
  ActivityIndicator, Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter, Stack } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/src/api";
import { Catalog, type ServiceDetail } from "@/src/services/website";

/**
 * Service detail screen.
 *
 * Route: /(customer)/services/[slug]/[sub]
 *   - [slug] = parent category slug (passed through navigation)
 *   - [sub]  = sub-service slug (used to fetch detail)
 *
 * Shows: long description, included features bullets, pricing band /
 * weekly+monthly rates if applicable, ETA, and a Book Now CTA that
 * deep-links into the existing booking flow with prefilled params.
 */

function formatNaira(kobo: number | null | undefined): string {
  if (kobo == null) return "—";
  return `\u20A6${(kobo / 100).toLocaleString()}`;
}

export default function ServiceDetailScreen() {
  const router = useRouter();
  const { slug, sub } = useLocalSearchParams<{ slug: string; sub: string }>();
  const [service, setService] = useState<ServiceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!sub) return;
    try {
      setError("");
      const s = await Catalog.service(String(sub));
      setService(s);
    } catch (e: any) {
      setError(e?.message || "Could not load service");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [sub]);
  useEffect(() => { load(); }, [load]);

  const onBook = () => {
    if (!service) return;
    if (service.custom_quote) {
      Alert.alert(
        "Custom Quote Required",
        "This service is priced per job. Our team will reach out within 24 hours to gather scope and send a quote.",
        [{ text: "OK", onPress: () => sendBookingIntent() }],
      );
      return;
    }
    sendBookingIntent();
  };

  // Hand off to the existing booking flow with prefilled context. The booking
  // screen reads `service_name` + `service_slug` and (for now) submits via
  // FastAPI's rescue endpoint; Phase 2b cutover will switch this to Postgres.
  const sendBookingIntent = () => {
    if (!service) return;
    router.push({
      pathname: "/(customer)/booking",
      params: {
        service_slug: service.slug,
        service_name: service.name,
        category_slug: String(slug),
        base_price_kobo: String(service.base_price_kobo ?? ""),
        custom_quote: service.custom_quote ? "1" : "0",
      },
    });
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID={`service-${sub}`}>
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView edges={["top"]} style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} testID="detail-back">
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.title} numberOfLines={1}>{service?.name || "Service"}</Text>
      </SafeAreaView>

      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 120 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.textDim} />}
      >
        {loading ? (
          <View style={{ paddingTop: 60, alignItems: "center" }}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : error || !service ? (
          <View style={styles.empty}>
            <Ionicons name="cloud-offline-outline" size={48} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>Could not load</Text>
            <Text style={styles.emptySub}>{error || "Service not found."}</Text>
          </View>
        ) : (
          <>
            {/* Pricing card */}
            <View style={styles.priceCard}>
              {service.custom_quote ? (
                <Text style={styles.priceQuote}>Custom Quote Required</Text>
              ) : service.weekly_price_kobo != null || service.monthly_price_kobo != null ? (
                <View style={{ gap: 6 }}>
                  <Row label="Daily" value={formatNaira(service.base_price_kobo)} />
                  {service.weekly_price_kobo != null ? <Row label="Weekly" value={formatNaira(service.weekly_price_kobo)} /> : null}
                  {service.monthly_price_kobo != null ? <Row label="Monthly" value={formatNaira(service.monthly_price_kobo)} /> : null}
                </View>
              ) : (
                <Text style={styles.priceMain}>
                  {service.min_price_kobo && service.max_price_kobo
                    ? `${formatNaira(service.min_price_kobo)} – ${formatNaira(service.max_price_kobo)}`
                    : formatNaira(service.base_price_kobo)}
                </Text>
              )}
              {service.estimated_duration_min ? (
                <View style={styles.etaPill}>
                  <Ionicons name="time-outline" size={11} color={colors.primary} />
                  <Text style={styles.etaText}>~{service.estimated_duration_min} minutes</Text>
                </View>
              ) : null}
            </View>

            {/* Description */}
            {service.description ? (
              <View style={{ marginTop: 18 }}>
                <Text style={styles.sectionLabel}>ABOUT THIS SERVICE</Text>
                <Text style={styles.body}>{service.description}</Text>
              </View>
            ) : null}

            {/* Features */}
            {service.features && service.features.length > 0 ? (
              <View style={{ marginTop: 22 }}>
                <Text style={styles.sectionLabel}>{'WHAT IS INCLUDED'}</Text>
                <View style={{ gap: 10, marginTop: 6 }}>
                  {service.features.map((f, i) => (
                    <View key={i} style={styles.featureRow}>
                      <Ionicons name="checkmark-circle" size={18} color={colors.primary} />
                      <Text style={styles.featureText}>{f}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      {service && !loading ? (
        <SafeAreaView edges={["bottom"]} style={styles.ctaBar}>
          <TouchableOpacity testID="book-now" style={styles.ctaBtn} onPress={onBook} activeOpacity={0.85}>
            <Text style={styles.ctaText}>{service.custom_quote ? "Request Quote" : "Book Now"}</Text>
            <Ionicons name="arrow-forward" size={18} color={colors.onPrimary} />
          </TouchableOpacity>
        </SafeAreaView>
      ) : null}
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
      <Text style={{ color: colors.textDim, fontSize: 13, fontWeight: "700", letterSpacing: 0.5 }}>{label.toUpperCase()}</Text>
      <Text style={{ color: colors.text, fontWeight: "800", fontSize: 15 }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingBottom: 14, gap: 12, backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  backBtn: { width: 36, height: 36, borderRadius: 100, justifyContent: "center", alignItems: "center", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft },
  title: { flex: 1, color: colors.text, fontSize: 17, fontWeight: "900", letterSpacing: -0.3 },

  priceCard: { backgroundColor: colors.surface, padding: 18, borderRadius: 16, borderWidth: 1, borderColor: colors.borderSoft, gap: 10 },
  priceMain: { color: colors.text, fontSize: 24, fontWeight: "900", letterSpacing: -0.6 },
  priceQuote: { color: colors.primary, fontSize: 18, fontWeight: "900" },
  etaPill: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 100, backgroundColor: colors.primarySoft },
  etaText: { color: colors.primary, fontSize: 11, fontWeight: "800" },

  sectionLabel: { color: colors.textDim, fontSize: 11, fontWeight: "900", letterSpacing: 1.2 },
  body: { color: colors.text, fontSize: 14, lineHeight: 22, marginTop: 8 },

  featureRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  featureText: { flex: 1, color: colors.text, fontSize: 14, lineHeight: 20 },

  ctaBar: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.borderSoft },
  ctaBtn: { backgroundColor: colors.primary, paddingVertical: 14, borderRadius: 100, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 8 },
  ctaText: { color: colors.onPrimary, fontWeight: "900", fontSize: 15 },

  empty: { padding: 40, alignItems: "center", gap: 8 },
  emptyTitle: { color: colors.text, fontSize: 15, fontWeight: "800", marginTop: 6 },
  emptySub: { color: colors.textDim, fontSize: 13, textAlign: "center", lineHeight: 18 },
});

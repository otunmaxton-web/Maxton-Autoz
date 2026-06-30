import { useEffect, useState, useCallback, useMemo } from "react";
import {
  View, Text, TouchableOpacity, ScrollView, StyleSheet, RefreshControl,
  ActivityIndicator, Alert, TextInput, Pressable, KeyboardAvoidingView, Platform,
  Linking,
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
 * weekly+monthly rates if applicable, ETA, the Phase 5 dynamic Booking
 * Intelligence form (booking_fields), and a Book Now CTA that deep-links
 * into the existing booking flow with prefilled params + the captured
 * extras encoded as JSON.
 */

function formatNaira(kobo: number | null | undefined): string {
  if (kobo == null) return "—";
  return `\u20A6${(kobo / 100).toLocaleString()}`;
}

/**
 * Maps website catalog category slugs to the legacy FastAPI service IDs the
 * existing `booking.tsx` (still on FastAPI until Phase 2b) expects to load.
 * Unknown slugs fall through unchanged.
 */
const CATEGORY_TO_LEGACY: Record<string, string> = {
  mobile_mechanic: "mechanic",
  light_duty_tow: "tow_light",
  heavy_duty_tow: "tow_heavy",
  tire_change: "tire_change",
  battery_service: "battery_boost",
  car_rental_fleet: "car_rental",
  lockout: "lockout",
};
function toLegacyServiceId(categorySlug: string): string {
  return CATEGORY_TO_LEGACY[categorySlug] || categorySlug;
}

type BookingField = {
  key: string;
  label: string;
  type: "text" | "number" | "select" | "date" | "textarea";
  required?: boolean;
  placeholder?: string;
  options?: string[];
};

export default function ServiceDetailScreen() {
  const router = useRouter();
  const { slug, sub } = useLocalSearchParams<{ slug: string; sub: string }>();
  const [service, setService] = useState<ServiceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  // Phase 5: dynamic form values keyed by field.key.
  const [extras, setExtras] = useState<Record<string, string>>({});
  // Visual error state per-field after attempted submit.
  const [touched, setTouched] = useState(false);
  // A.2 parity — track which FAQ rows are expanded (multiple allowed).
  const [openFaqIds, setOpenFaqIds] = useState<Set<number>>(new Set());
  const toggleFaq = (id: number) => {
    setOpenFaqIds((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  };

  const fields: BookingField[] = useMemo(() => {
    const raw = service?.booking_fields;
    if (!raw || !Array.isArray(raw)) return [];
    return raw.filter((f): f is BookingField =>
      !!f && typeof f === "object" && typeof (f as BookingField).key === "string" &&
      typeof (f as BookingField).label === "string" &&
      ["text", "number", "select", "date", "textarea"].includes((f as BookingField).type),
    );
  }, [service]);

  const missingRequired = useMemo(
    () => fields.filter((f) => f.required && !(extras[f.key] || "").trim()).map((f) => f.key),
    [fields, extras],
  );

  const load = useCallback(async () => {
    if (!sub) return;
    try {
      setError("");
      const s = await Catalog.service(String(sub));
      if (!s || !s.slug) {
        setError("Service not found.");
        return;
      }
      setService(s);
      // Seed extras with empty values for each booking field so controlled
      // inputs work and the field order is preserved.
      if (s.booking_fields && Array.isArray(s.booking_fields)) {
        const seed: Record<string, string> = {};
        for (const f of s.booking_fields as BookingField[]) seed[f.key] = "";
        setExtras(seed);
      } else {
        setExtras({});
      }
      setTouched(false);
    } catch (e: any) {
      const status = e?.response?.status;
      if (status === 401) setError("Please sign in to view this service.");
      else if (status === 404) setError("This service is no longer available.");
      else setError(e?.message || "Could not load service");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [sub]);
  useEffect(() => { load(); }, [load]);

  const onBook = () => {
    if (!service) return;
    // Required-field gate.
    if (missingRequired.length > 0) {
      setTouched(true);
      const labels = fields.filter((f) => missingRequired.includes(f.key)).map((f) => f.label).join(", ");
      Alert.alert("Missing details", `Please fill: ${labels}`);
      return;
    }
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
  // FastAPI's bookings endpoint; Phase 2b cutover will switch this to Postgres.
  //
  // We pass three things for Booking Intelligence:
  //   - `extras_json`   : raw JSON object of captured field values (machine-readable)
  //   - `extras_labels` : human-readable "Label: value" newline-joined string
  //   - `serviceId`     : legacy FastAPI ID derived from the category slug so the
  //                       existing booking.tsx can still load the parent service row.
  const sendBookingIntent = () => {
    if (!service) return;
    const captured: Record<string, string> = {};
    const labelLines: string[] = [];
    for (const f of fields) {
      const v = (extras[f.key] || "").trim();
      if (v) {
        captured[f.key] = v;
        labelLines.push(`• ${f.label}: ${v}`);
      }
    }
    const extrasJson = Object.keys(captured).length > 0 ? JSON.stringify(captured) : "";
    const extrasLabels = labelLines.length > 0 ? `${service.name} details:\n${labelLines.join("\n")}` : "";

    router.push({
      pathname: "/(customer)/booking",
      params: {
        // Legacy bridge so booking.tsx can still load /api/services from FastAPI.
        serviceId: toLegacyServiceId(String(slug)),
        // New Phase 5 fields:
        service_slug: service.slug,
        service_name: service.name,
        category_slug: String(slug),
        base_price_kobo: String(service.base_price_kobo ?? ""),
        custom_quote: service.custom_quote ? "1" : "0",
        extras_json: extrasJson,
        extras_labels: extrasLabels,
      },
    });
  };

  const renderField = (f: BookingField) => {
    const value = extras[f.key] || "";
    const isMissing = touched && f.required && !value.trim();
    const setVal = (v: string) => setExtras((p) => ({ ...p, [f.key]: v }));

    if (f.type === "select") {
      const options = Array.isArray(f.options) ? f.options : [];
      return (
        <View key={f.key} style={styles.fieldWrap}>
          <Text style={styles.fieldLabel}>
            {f.label}{f.required ? <Text style={{ color: colors.danger || "#c00" }}> *</Text> : null}
          </Text>
          <View style={styles.optionsRow}>
            {options.map((opt) => {
              const active = value === opt;
              return (
                <Pressable
                  key={opt}
                  testID={`extra-${f.key}-${opt}`}
                  onPress={() => setVal(opt)}
                  style={[styles.optionPill, active && styles.optionPillActive, isMissing && styles.fieldErrorBorder]}
                >
                  <Text style={[styles.optionText, active && styles.optionTextActive]}>{opt}</Text>
                </Pressable>
              );
            })}
          </View>
          {isMissing ? <Text style={styles.fieldErrorText}>Required</Text> : null}
        </View>
      );
    }

    if (f.type === "textarea") {
      return (
        <View key={f.key} style={styles.fieldWrap}>
          <Text style={styles.fieldLabel}>
            {f.label}{f.required ? <Text style={{ color: colors.danger || "#c00" }}> *</Text> : null}
          </Text>
          <TextInput
            testID={`extra-${f.key}`}
            value={value}
            onChangeText={setVal}
            placeholder={f.placeholder || ""}
            placeholderTextColor={colors.textMuted}
            multiline
            numberOfLines={3}
            style={[styles.input, styles.textarea, isMissing && styles.fieldErrorBorder]}
          />
          {isMissing ? <Text style={styles.fieldErrorText}>Required</Text> : null}
        </View>
      );
    }

    return (
      <View key={f.key} style={styles.fieldWrap}>
        <Text style={styles.fieldLabel}>
          {f.label}{f.required ? <Text style={{ color: colors.danger || "#c00" }}> *</Text> : null}
        </Text>
        <TextInput
          testID={`extra-${f.key}`}
          value={value}
          onChangeText={setVal}
          placeholder={f.placeholder || ""}
          placeholderTextColor={colors.textMuted}
          keyboardType={f.type === "number" ? "numeric" : "default"}
          autoCapitalize={f.type === "text" ? "sentences" : "none"}
          style={[styles.input, isMissing && styles.fieldErrorBorder]}
        />
        {isMissing ? <Text style={styles.fieldErrorText}>Required</Text> : null}
      </View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID={`service-${sub}`}>
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView edges={["top"]} style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} testID="detail-back">
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.title} numberOfLines={1}>{service?.name || "Service"}</Text>
        <View style={{ width: 36 }} />
      </SafeAreaView>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 140 }}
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
              {/* Breadcrumb (Home › Services › Category › Sub) */}
              <View style={styles.breadcrumb} testID="breadcrumb">
                <TouchableOpacity onPress={() => router.replace("/(customer)/home")}>
                  <Text style={styles.breadDim}>Home</Text>
                </TouchableOpacity>
                <Ionicons name="chevron-forward" size={11} color={colors.textMuted} />
                <Text style={styles.breadDim}>Services</Text>
                {service.parent_name ? (
                  <>
                    <Ionicons name="chevron-forward" size={11} color={colors.textMuted} />
                    <TouchableOpacity
                      onPress={() => router.replace({ pathname: "/(customer)/services/[slug]", params: { slug: String(slug) } })}
                    >
                      <Text style={styles.breadDim} numberOfLines={1}>{service.parent_name}</Text>
                    </TouchableOpacity>
                  </>
                ) : null}
                <Ionicons name="chevron-forward" size={11} color={colors.textMuted} />
                <Text style={styles.breadCurrent} numberOfLines={1}>{service.name}</Text>
              </View>

              {/* Hero — navy block with eyebrow, title, description and badge row */}
              <View style={styles.hero} testID="service-hero">
                <View style={styles.heroEyebrowWrap}>
                  <View style={styles.heroDot} />
                  <Text style={styles.heroEyebrow} numberOfLines={1}>
                    {(service.parent_name || "Service").toUpperCase()}
                  </Text>
                </View>
                <Text style={styles.heroTitle} numberOfLines={3}>{service.name}</Text>
                {service.description ? (
                  <Text style={styles.heroDesc} numberOfLines={5}>{service.description}</Text>
                ) : service.short_description ? (
                  <Text style={styles.heroDesc} numberOfLines={3}>{service.short_description}</Text>
                ) : null}

                <View style={styles.heroBadges}>
                  {service.estimated_duration_min ? (
                    <View style={styles.heroBadge}>
                      <Ionicons name="time-outline" size={11} color="#E0B96A" />
                      <Text style={styles.heroBadgeText}>~{service.estimated_duration_min} min</Text>
                    </View>
                  ) : null}
                  <View style={styles.heroBadge}>
                    <Ionicons name="shield-checkmark" size={11} color="#E0B96A" />
                    <Text style={styles.heroBadgeText}>Insured & warranted</Text>
                  </View>
                  {service.review_count && service.review_count > 0 ? (
                    <View style={styles.heroBadge}>
                      <Ionicons name="star" size={11} color="#E0B96A" />
                      <Text style={styles.heroBadgeText}>
                        {(service.avg_rating || 0).toFixed(1)} · {service.review_count}
                      </Text>
                    </View>
                  ) : null}
                  <View style={[styles.heroBadge, styles.heroBadgeGold]}>
                    <Text style={styles.heroBadgeGoldText} numberOfLines={1}>
                      {service.custom_quote
                        ? "Custom quote"
                        : service.weekly_price_kobo != null || service.monthly_price_kobo != null
                        ? `Daily ${formatNaira(service.base_price_kobo)}`
                        : service.min_price_kobo && service.max_price_kobo
                        ? `${formatNaira(service.min_price_kobo)} – ${formatNaira(service.max_price_kobo)}`
                        : `Starting at ${formatNaira(service.base_price_kobo)}`}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={{ padding: 20 }}>
              {/* Extra rental tiers (Weekly/Monthly) — surfaced as a card under the hero */}
              {service.weekly_price_kobo != null || service.monthly_price_kobo != null ? (
                <View style={styles.priceCard}>
                  <View style={{ gap: 8 }}>
                    <Row label="Daily" value={formatNaira(service.base_price_kobo)} />
                    {service.weekly_price_kobo != null ? <Row label="Weekly" value={formatNaira(service.weekly_price_kobo)} /> : null}
                    {service.monthly_price_kobo != null ? <Row label="Monthly" value={formatNaira(service.monthly_price_kobo)} /> : null}
                  </View>
                </View>
              ) : null}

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

              {/* Phase 5: dynamic Booking Intelligence form */}
              {fields.length > 0 ? (
                <View style={{ marginTop: 24 }} testID="booking-fields">
                  <Text style={styles.sectionLabel}>SERVICE DETAILS</Text>
                  <Text style={[styles.body, { marginBottom: 6 }]}>
                    Help us prepare the right tools and parts.
                  </Text>
                  <View style={styles.fieldsCard}>
                    {fields.map(renderField)}
                  </View>
                </View>
              ) : null}

              {/* A.2 parity — FAQs accordion */}
              {service.faqs && service.faqs.length > 0 ? (
                <View style={{ marginTop: 28 }} testID="faqs-section">
                  <Text style={styles.sectionLabel}>FREQUENTLY ASKED</Text>
                  <View style={styles.faqCard}>
                    {service.faqs.map((f) => {
                      const isOpen = openFaqIds.has(f.id);
                      return (
                        <Pressable
                          key={f.id}
                          testID={`faq-${f.id}`}
                          onPress={() => toggleFaq(f.id)}
                          style={[styles.faqRow, isOpen && styles.faqRowOpen]}
                        >
                          <View style={styles.faqHead}>
                            <Text style={styles.faqQ} numberOfLines={isOpen ? undefined : 2}>
                              {f.question}
                            </Text>
                            <Ionicons
                              name={isOpen ? "remove-circle" : "add-circle-outline"}
                              size={20}
                              color={isOpen ? colors.primary : colors.textDim}
                            />
                          </View>
                          {isOpen ? <Text style={styles.faqA}>{f.answer}</Text> : null}
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {/* A.2 parity — Customer reviews */}
              {service.review_count && service.review_count > 0 ? (
                <View style={{ marginTop: 28 }} testID="reviews-section">
                  <View style={styles.reviewsHead}>
                    <Text style={styles.sectionLabel}>CUSTOMER REVIEWS</Text>
                    <View style={styles.ratingPill}>
                      <Ionicons name="star" size={12} color={colors.primary} />
                      <Text style={styles.ratingValue}>{(service.avg_rating || 0).toFixed(1)}</Text>
                      <Text style={styles.ratingCount}>· {service.review_count} review{service.review_count === 1 ? "" : "s"}</Text>
                    </View>
                  </View>
                  <View style={{ gap: 10, marginTop: 6 }}>
                    {(service.reviews || []).slice(0, 5).map((r) => (
                      <View key={r.id} style={styles.reviewCard} testID={`review-${r.id}`}>
                        <View style={styles.reviewHead}>
                          <Text style={styles.reviewName}>{r.name}</Text>
                          <View style={styles.reviewStars}>
                            {[1, 2, 3, 4, 5].map((n) => (
                              <Ionicons
                                key={n}
                                name={n <= r.rating ? "star" : "star-outline"}
                                size={11}
                                color={n <= r.rating ? colors.primary : colors.textMuted}
                              />
                            ))}
                          </View>
                        </View>
                        <Text style={styles.reviewBody} numberOfLines={6}>{r.comment}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}

              {/* Web-parity — Related services in the same category */}
              {service.related && service.related.length > 0 ? (
                <View style={{ marginTop: 28 }} testID="related-section">
                  <Text style={styles.sectionLabel}>OTHER SERVICES YOU MIGHT NEED</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 10, paddingVertical: 10, paddingRight: 6 }}
                  >
                    {service.related.map((r) => (
                      <TouchableOpacity
                        key={r.slug}
                        activeOpacity={0.7}
                        testID={`related-${r.slug}`}
                        onPress={() => router.replace({ pathname: "/(customer)/services/[slug]/[sub]", params: { slug: String(slug), sub: r.slug } })}
                        style={styles.relatedCard}
                      >
                        <View style={styles.relatedIcon}>
                          <Ionicons name="arrow-forward" size={16} color={colors.onPrimary} />
                        </View>
                        <Text style={styles.relatedName} numberOfLines={2}>{r.name}</Text>
                        <Text style={styles.relatedSub} numberOfLines={3}>{r.short_description}</Text>
                        <View style={styles.relatedFootRow}>
                          <Text style={styles.relatedPrice}>
                            {r.custom_quote ? "Custom quote" : `From ${formatNaira(r.base_price_kobo)}`}
                          </Text>
                          <Ionicons name="chevron-forward" size={14} color={colors.textMuted} />
                        </View>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              ) : null}

              </View>{/* close padding wrapper opened under hero */}
            </>
          )}
        </ScrollView>

        {service && !loading ? (
          <SafeAreaView edges={["bottom"]} style={styles.ctaBar}>
            <View style={styles.ctaRow}>
              <TouchableOpacity
                testID="cta-call-dispatch"
                onPress={() => Linking.openURL("tel:+2348109964986")}
                style={styles.ctaSecondaryBtn}
                activeOpacity={0.8}
              >
                <Ionicons name="call" size={16} color={colors.text} />
                <Text style={styles.ctaSecondaryText}>Call dispatch</Text>
              </TouchableOpacity>
              <TouchableOpacity testID="book-now" style={styles.ctaBtn} onPress={onBook} activeOpacity={0.85}>
                <Text style={styles.ctaText}>{service.custom_quote ? "Request Quote" : "Book Now"}</Text>
                <Ionicons name="arrow-forward" size={18} color={colors.onPrimary} />
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        ) : null}
      </KeyboardAvoidingView>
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

const NAVY = "#0F1B3D";

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingBottom: 14, gap: 12, backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  backBtn: { width: 36, height: 36, borderRadius: 100, justifyContent: "center", alignItems: "center", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft },
  title: { flex: 1, color: colors.text, fontSize: 17, fontWeight: "900", letterSpacing: -0.3, textAlign: "center" },

  // Breadcrumb
  breadcrumb: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 20, paddingVertical: 10, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.borderSoft, flexWrap: "wrap" },
  breadDim: { color: colors.textDim, fontSize: 11, fontWeight: "700" },
  breadCurrent: { color: colors.text, fontSize: 11, fontWeight: "900", flexShrink: 1 },

  // Hero — navy block with gold accents (parity with website service hero)
  hero: { backgroundColor: NAVY, paddingHorizontal: 22, paddingTop: 24, paddingBottom: 28 },
  heroEyebrowWrap: { flexDirection: "row", alignItems: "center", gap: 6 },
  heroDot: { width: 5, height: 5, borderRadius: 5, backgroundColor: "#E0B96A" },
  heroEyebrow: { color: "#E0B96A", fontSize: 10, fontWeight: "900", letterSpacing: 1.6 },
  heroTitle: { color: "#FFFFFF", fontSize: 26, fontWeight: "900", letterSpacing: -0.6, lineHeight: 30, marginTop: 12 },
  heroDesc: { color: "rgba(255,255,255,0.78)", fontSize: 14, lineHeight: 21, marginTop: 12 },
  heroBadges: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 },
  heroBadge: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 100, backgroundColor: "rgba(255,255,255,0.10)", borderWidth: 1, borderColor: "rgba(255,255,255,0.16)" },
  heroBadgeText: { color: "rgba(255,255,255,0.85)", fontSize: 11, fontWeight: "700" },
  heroBadgeGold: { backgroundColor: "rgba(224,185,106,0.18)", borderColor: "rgba(224,185,106,0.40)" },
  heroBadgeGoldText: { color: "#E0B96A", fontSize: 11, fontWeight: "900" },

  priceCard: { backgroundColor: colors.surface, padding: 18, borderRadius: 16, borderWidth: 1, borderColor: colors.borderSoft, gap: 10 },
  priceMain: { color: colors.text, fontSize: 24, fontWeight: "900", letterSpacing: -0.6 },
  priceQuote: { color: colors.primary, fontSize: 18, fontWeight: "900" },
  etaPill: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 100, backgroundColor: colors.primarySoft },
  etaText: { color: colors.primary, fontSize: 11, fontWeight: "800" },

  sectionLabel: { color: colors.textDim, fontSize: 11, fontWeight: "900", letterSpacing: 1.2 },
  body: { color: colors.text, fontSize: 14, lineHeight: 22, marginTop: 8 },

  featureRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  featureText: { flex: 1, color: colors.text, fontSize: 14, lineHeight: 20 },

  // Phase 5 dynamic-form fields card.
  fieldsCard: { marginTop: 10, backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.borderSoft, padding: 16, gap: 14 },
  fieldWrap: { gap: 6 },
  fieldLabel: { color: colors.textDim, fontSize: 12, fontWeight: "800", letterSpacing: 0.4 },
  input: { backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.borderSoft, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, color: colors.text, fontSize: 14 },
  textarea: { minHeight: 80, textAlignVertical: "top" },
  optionsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  optionPill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 100, borderWidth: 1, borderColor: colors.borderSoft, backgroundColor: colors.bg },
  optionPillActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  optionText: { color: colors.textDim, fontSize: 13, fontWeight: "700" },
  optionTextActive: { color: colors.primary, fontWeight: "800" },
  fieldErrorBorder: { borderColor: colors.danger || "#c00" },
  fieldErrorText: { color: colors.danger || "#c00", fontSize: 11, fontWeight: "700" },

  // A.2 parity — FAQ accordion
  faqCard: { marginTop: 10, backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.borderSoft, overflow: "hidden" },
  faqRow: { paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  faqRowOpen: { backgroundColor: colors.primarySoft },
  faqHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  faqQ: { flex: 1, color: colors.text, fontSize: 13, fontWeight: "800", lineHeight: 18 },
  faqA: { marginTop: 8, color: colors.textDim, fontSize: 12, lineHeight: 18 },

  // A.2 parity — Reviews
  reviewsHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" },
  ratingPill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 100, backgroundColor: colors.primarySoft },
  ratingValue: { color: colors.primary, fontSize: 12, fontWeight: "900" },
  ratingCount: { color: colors.textDim, fontSize: 11, fontWeight: "700" },
  reviewCard: { backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.borderSoft, padding: 14 },
  reviewHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  reviewName: { color: colors.text, fontSize: 13, fontWeight: "800", flex: 1 },
  reviewStars: { flexDirection: "row", gap: 1 },
  reviewBody: { marginTop: 6, color: colors.textDim, fontSize: 12, lineHeight: 18 },

  // Related services horizontal carousel
  relatedCard: { width: 200, backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.borderSoft, padding: 14, gap: 8 },
  relatedIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: NAVY, justifyContent: "center", alignItems: "center" },
  relatedName: { color: colors.text, fontSize: 14, fontWeight: "900", marginTop: 4 },
  relatedSub: { color: colors.textDim, fontSize: 12, lineHeight: 16 },
  relatedFootRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.borderSoft, marginTop: 4 },
  relatedPrice: { color: colors.text, fontSize: 11, fontWeight: "900" },

  // CTA bar
  ctaBar: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.borderSoft },
  ctaRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  ctaSecondaryBtn: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 100, borderWidth: 1, borderColor: colors.borderSoft, backgroundColor: colors.surface },
  ctaSecondaryText: { color: colors.text, fontSize: 12, fontWeight: "900" },
  ctaBtn: { flex: 1, backgroundColor: colors.primary, paddingVertical: 14, borderRadius: 100, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 8 },
  ctaText: { color: colors.onPrimary, fontWeight: "900", fontSize: 15 },

  empty: { padding: 40, alignItems: "center", gap: 8 },
  emptyTitle: { color: colors.text, fontSize: 15, fontWeight: "800", marginTop: 6 },
  emptySub: { color: colors.textDim, fontSize: 13, textAlign: "center", lineHeight: 18 },
});

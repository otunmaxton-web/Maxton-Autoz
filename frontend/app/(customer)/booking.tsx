import { useEffect, useState, useMemo } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, TextInput, Modal, Platform, Image } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import DateTimePicker from "@react-native-community/datetimepicker";
import { api, colors, formatPrice, DEFAULT_LOCATION } from "@/src/api";
import { track, FirebaseEvents } from "@/src/analytics";
import { useAuth } from "@/src/context/AuthContext";
import { Bookings as WebsiteBookings, Catalog } from "@/src/services/website";

type SubService = { id: string; name: string; desc: string; price: number; market_low: number; market_high: number; eta_min: number };

function serviceIcon(id: string, cat: string): keyof typeof Ionicons.glyphMap {
  const m: Record<string, keyof typeof Ionicons.glyphMap> = {
    mechanic: "construct-outline", tow_light: "car-sport-outline", tow_heavy: "bus-outline",
    tire_change: "disc-outline", battery_boost: "battery-charging-outline",
    car_rental: "key-outline", lockout: "lock-closed-outline",
  };
  return m[id] || m[cat] || "construct-outline";
}

/** Turns "tire_size" or "tireSize" into "Tire size" for the extras summary card. */
function prettyKey(k: string): string {
  const cleaned = k.replace(/[_-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().trim();
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export default function Booking() {
  // Phase 5: when navigated from /(customer)/services/[slug]/[sub] the
  // detail screen forwards `service_slug` + `service_name` + `extras_json`
  // (machine-readable JSON object of captured dynamic-form values) +
  // `extras_labels` (human-readable lines). The legacy callers (home tiles)
  // just pass `serviceId`.
  const {
    serviceId,
    emergency,
    service_name: serviceNameOverride,
    service_slug,
    category_slug,
    base_price_kobo,
    custom_quote: customQuoteParam,
    extras_json,
    extras_labels,
  } = useLocalSearchParams<{
    serviceId: string;
    emergency?: string;
    service_name?: string;
    service_slug?: string;
    category_slug?: string;
    base_price_kobo?: string;
    custom_quote?: string;
    extras_json?: string;
    extras_labels?: string;
  }>();
  const router = useRouter();
  const { user } = useAuth();
  const [service, setService] = useState<any>(null);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [selectedVehicle, setSelectedVehicle] = useState<string | null>(null);
  const [selectedSub, setSelectedSub] = useState<string | null>(null);
  // Pre-populate notes with the labeled extras hand-off so the dispatcher
  // sees the service-specific details immediately on the booking row.
  const [notes, setNotes] = useState<string>(typeof extras_labels === "string" ? extras_labels : "");
  const [busy, setBusy] = useState(false);

  // B — Mobile booking polish: scheduling, payment method, optional photos.
  // Defaults are "ASAP" (no date) + "Cash on completion" so a one-tap rescue
  // (Emergency CTA flow) still works without any extra interaction.
  const [scheduledAt, setScheduledAt] = useState<Date | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  type PayMethod = "cash" | "card" | "transfer";
  const [payMethod, setPayMethod] = useState<PayMethod>("cash");
  type Photo = { uri: string; base64: string };
  const [photos, setPhotos] = useState<Photo[]>([]);
  // Photo upload limits — keeps Netlify payloads bounded (each ~50KB base64).
  const MAX_PHOTOS = 3;
  const MAX_PHOTO_KB = 200;

  /**
   * Cross-platform confirmation banner. `Alert.alert` is a no-op on
   * react-native-web (Expo preview / future web build), so we render an
   * always-available in-screen Modal. On native, this still works fine — it
   * just looks like a regular bottom-sheet style dialog.
   */
  type FeedbackKind = "success" | "error" | null;
  const [feedback, setFeedback] = useState<{
    kind: FeedbackKind;
    title: string;
    message: string;
    primary?: { label: string; onPress: () => void };
    secondary?: { label: string; onPress: () => void };
  }>({ kind: null, title: "", message: "" });
  const dismissFeedback = () => setFeedback((p) => ({ ...p, kind: null }));

  // Parse the JSON extras hand-off once for the read-only summary card.
  const bookingExtras: { key: string; value: string }[] = useMemo(() => {
    if (!extras_json) return [];
    try {
      const parsed = JSON.parse(String(extras_json));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return Object.entries(parsed).map(([k, v]) => ({ key: k, value: String(v) }));
      }
    } catch {
      /* ignore malformed payload */
    }
    return [];
  }, [extras_json]);

  useEffect(() => {
    (async () => {
      // Catalog-first: if the previous screen forwarded a website service_slug
      // (Phase 5B navigation contract — Home → Category → Sub-Service → Booking)
      // we resolve the service via the website Catalog API (Postgres source of
      // truth). This guarantees mobile-website parity: same name, description,
      // price, ETA, booking_fields, EVERY time.
      //
      // We only fall back to the FastAPI /services list when the legacy
      // serviceId path is used (e.g. legacy home tiles or deep-links).
      const websiteSlug = typeof service_slug === "string" && service_slug ? service_slug : "";
      const websiteName = typeof serviceNameOverride === "string" && serviceNameOverride ? serviceNameOverride : "";
      const websitePriceKobo = base_price_kobo ? Number(base_price_kobo) : NaN;
      const isCustomQuote = customQuoteParam === "1";

      // Vehicles — auth-protected. Keep resilient to 401 (FastAPI auth gap).
      const vehiclesPromise = api.get("/vehicles").catch(() => ({ data: { vehicles: [] } }));

      if (websiteSlug) {
        // Try the Catalog API for the freshest service data.
        let synthesized: any = {
          id: websiteSlug,
          slug: websiteSlug,
          name: websiteName || websiteSlug,
          desc: "",
          category: typeof category_slug === "string" ? category_slug : websiteSlug,
          base_price: Number.isFinite(websitePriceKobo) ? websitePriceKobo : 0,
          eta_min: 0,
          subservices: [],
          custom_quote: isCustomQuote,
        };
        try {
          const detail = await Catalog.service(websiteSlug);
          synthesized = {
            id: detail.slug,
            slug: detail.slug,
            name: detail.name,
            desc: detail.description || detail.short_description || "",
            category: detail.category || category_slug || detail.parent_slug,
            base_price: detail.base_price_kobo ?? detail.min_price_kobo ?? 0,
            eta_min: detail.estimated_duration_min ?? 0,
            subservices: [],
            custom_quote: !!detail.custom_quote,
            min_price_kobo: detail.min_price_kobo,
            max_price_kobo: detail.max_price_kobo,
          };
        } catch {
          // Catalog miss — keep synthesized fallback (no crash).
        }
        const v = await vehiclesPromise;
        setService(synthesized);
        const vehList = Array.isArray(v.data.vehicles) ? v.data.vehicles : [];
        setVehicles(vehList);
        if (vehList[0]) setSelectedVehicle(vehList[0].vehicle_id);
        return;
      }

      // Legacy path — pull from FastAPI services list by id.
      const s = await api.get("/services").catch(() => ({ data: { services: [] } }));
      const v = await vehiclesPromise;
      const svc = s.data.services.find((x: any) => x.id === serviceId);
      setService(svc || (serviceNameOverride ? {
        id: String(serviceId || ""),
        name: String(serviceNameOverride),
        desc: "",
        category: String(serviceId || ""),
        base_price: 0,
        eta_min: 0,
        subservices: [],
      } : null));
      const vehList = Array.isArray(v.data.vehicles) ? v.data.vehicles : [];
      setVehicles(vehList);
      if (vehList[0]) setSelectedVehicle(vehList[0].vehicle_id);
    })();
  }, [serviceId, serviceNameOverride, service_slug, category_slug, base_price_kobo, customQuoteParam]);

  const subservices: SubService[] = useMemo(() => service?.subservices || [], [service]);
  const chosenSub = useMemo(() => subservices.find(s => s.id === selectedSub) || null, [subservices, selectedSub]);
  const displayPrice = chosenSub ? chosenSub.price : service?.base_price;
  const displayEta = chosenSub ? chosenSub.eta_min : service?.eta_min;

  // Booking wizard progress — derives current step from form state. Used
  // to render the navy step-indicator at the top of the screen. Steps:
  //   1. Job type   — done when there's a service (or sub-service if catalog has subs)
  //   2. Vehicle    — done when selectedVehicle is set
  //   3. Schedule   — done when scheduledAt is set OR "ASAP" is the only option
  //   4. Location   — always considered done (uses GPS default)
  //   5. Payment    — done when payMethod is set (defaults to "cash")
  //   6. Confirm    — final step; reached when busy or after submit
  const progress = useMemo(() => {
    const hasJob = subservices.length === 0 ? !!service : !!selectedSub;
    const hasVehicle = !!selectedVehicle;
    const hasSchedule = scheduledAt !== null; // ASAP also counts only when picked
    const hasPay = !!payMethod;
    const steps = [
      { key: "job", label: "Job", done: hasJob },
      { key: "vehicle", label: "Vehicle", done: hasVehicle },
      { key: "schedule", label: "Schedule", done: hasSchedule },
      { key: "location", label: "Location", done: true },
      { key: "payment", label: "Pay", done: hasPay },
      { key: "review", label: "Review", done: false },
    ];
    // Active step = first un-done step (or last "review" once all are done)
    const activeIdx = steps.findIndex((s) => !s.done);
    return { steps, activeIdx: activeIdx === -1 ? steps.length - 1 : activeIdx };
  }, [service, selectedSub, selectedVehicle, scheduledAt, payMethod, subservices.length]);

  // Insert/replace photos via the OS image picker. Each photo is stored as a
  // base64 string in memory (small thumbnails). When Cloudinary keys are
  // configured we'll swap this for a signed-upload pipeline.
  const addPhoto = async () => {
    if (photos.length >= MAX_PHOTOS) {
      setFeedback({
        kind: "error", title: "Photo limit reached",
        message: `You can attach up to ${MAX_PHOTOS} photos per booking.`,
        primary: { label: "OK", onPress: dismissFeedback },
      });
      return;
    }
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setFeedback({
        kind: "error", title: "Photo access needed",
        message: "Grant photo library access in Settings to attach images.",
        primary: { label: "OK", onPress: dismissFeedback },
      });
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"], quality: 0.55, base64: true, allowsEditing: false, exif: false,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const a = result.assets[0];
    if (!a.base64) return;
    const sizeKb = Math.ceil(a.base64.length * 0.75 / 1024); // rough JPG size
    if (sizeKb > MAX_PHOTO_KB) {
      setFeedback({
        kind: "error", title: "Photo too large",
        message: `Each photo must be under ${MAX_PHOTO_KB}KB. This one is ${sizeKb}KB. Try a smaller shot.`,
        primary: { label: "OK", onPress: dismissFeedback },
      });
      return;
    }
    setPhotos((p) => [...p, { uri: a.uri, base64: `data:image/jpeg;base64,${a.base64}` }]);
  };
  const removePhoto = (idx: number) => setPhotos((p) => p.filter((_, i) => i !== idx));

  const PAY_OPTIONS: { id: PayMethod; label: string; icon: keyof typeof Ionicons.glyphMap; sub: string }[] = [
    { id: "cash", label: "Cash on completion", icon: "cash-outline", sub: "Pay the technician after the job is done" },
    { id: "card", label: "Pay with card", icon: "card-outline", sub: "Secure online payment (Paystack)" },
    { id: "transfer", label: "Bank transfer", icon: "swap-horizontal-outline", sub: "Bank details sent on confirmation" },
  ];

  const formatSchedule = (d: Date | null): string => {
    if (!d) return "As soon as possible";
    const day = d.toLocaleDateString("en-NG", { weekday: "short", day: "numeric", month: "short" });
    const tm = d.toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" });
    return `${day} · ${tm}`;
  };

  const onPickDate = (_e: unknown, picked?: Date) => {
    setShowDatePicker(Platform.OS === "ios"); // keep inline on iOS, dismiss on Android
    if (picked) {
      const base = scheduledAt || new Date();
      const next = new Date(base);
      next.setFullYear(picked.getFullYear(), picked.getMonth(), picked.getDate());
      setScheduledAt(next);
    }
  };
  const onPickTime = (_e: unknown, picked?: Date) => {
    setShowTimePicker(Platform.OS === "ios");
    if (picked) {
      const base = scheduledAt || new Date();
      const next = new Date(base);
      next.setHours(picked.getHours(), picked.getMinutes(), 0, 0);
      setScheduledAt(next);
    }
  };
  const clearSchedule = () => setScheduledAt(null);

  const confirm = async () => {
    if (subservices.length > 0 && !selectedSub) {
      setFeedback({
        kind: "error",
        title: "Select a job",
        message: "Please choose the type of job you need.",
        primary: { label: "OK", onPress: dismissFeedback },
      });
      return;
    }
    setBusy(true);
    try {
      // Phase 5: forward `booking_fields` (raw JSON object). Existing FastAPI
      // bookings endpoint ignores unknown extras; the Netlify Postgres
      // endpoint persists them in the bookings.booking_fields JSONB column.
      let parsedExtras: Record<string, string> | null = null;
      if (extras_json) {
        try { const p = JSON.parse(String(extras_json)); if (p && typeof p === "object" && !Array.isArray(p)) parsedExtras = p; } catch {}
      }

      // B — Mobile booking polish: pack scheduling, payment method, and
      // (optionally) up to MAX_PHOTOS small base64 thumbnails into the
      // booking_fields JSON so they reach the dispatcher console + Postgres.
      const polishFields: Record<string, string> = {
        ...(parsedExtras || {}),
        payment_method: payMethod,
        scheduled_at: scheduledAt ? scheduledAt.toISOString() : "asap",
        photo_count: String(photos.length),
      };
      photos.slice(0, MAX_PHOTOS).forEach((p, i) => {
        // Truncate to a short marker for now — full Cloudinary upload TBD when
        // CLOUDINARY_CLOUD_NAME / UPLOAD_PRESET arrive on Netlify.
        polishFields[`photo_${i + 1}`] = p.base64.slice(0, 240);
      });

      // Phase 2b — dual-write strategy (resilient against the Phase 1 auth gap):
      //   1. POST to legacy FastAPI /bookings → unlocks mock GPS dispatch + tracking.
      //   2. POST to Netlify /api/booking      → persists booking_fields in Postgres
      //      for the dispatcher console.
      // We RACE both writes. If the legacy write succeeds, we navigate to the
      // real-time tracking screen as before. If only the Netlify write succeeds
      // (e.g. user only has a Netlify token + FastAPI 401s), we still confirm the
      // booking to the user and navigate to /history so they can see it.
      const chosenVehicle = vehicles.find((vv) => vv.vehicle_id === selectedVehicle);
      const serviceLabel = (chosenSub?.name || service?.name || serviceId || "").toString().slice(0, 120);
      // Phase 2b — Netlify endpoint validates vehicle_make/model/year as
      // non-empty. When the user has no synced vehicle (because /api/vehicles
      // is currently 401 against legacy auth), we substitute placeholder
      // values so the booking still lands. The dispatcher console will surface
      // this as "Unspecified" and can follow up.
      const safeMake = (chosenVehicle?.make || "Unspecified").toString().slice(0, 80);
      const safeModel = (chosenVehicle?.model || "Unspecified").toString().slice(0, 80);
      const safeYear = String(chosenVehicle?.year || new Date().getFullYear());
      const netlifyPayload = user?.email ? {
        name: (user.name || "Maxton Customer").slice(0, 120),
        email: user.email,
        phone: (user.phone || "+2340000000000").slice(0, 40),
        service: serviceLabel,
        vehicle_make: safeMake,
        vehicle_model: safeModel,
        vehicle_year: safeYear,
        preferred_date: new Date().toISOString().slice(0, 10),
        preferred_time: "",
        location: DEFAULT_LOCATION.address || "",
        notes,
        ...(parsedExtras ? { booking_fields: parsedExtras } : {}),
      } : null;

      const [legacyRes, netlifyRes] = await Promise.allSettled([
        api.post("/bookings", {
          service_id: serviceId,
          sub_service_id: selectedSub || null,
          vehicle_id: selectedVehicle,
          location_lat: DEFAULT_LOCATION.lat,
          location_lng: DEFAULT_LOCATION.lng,
          location_address: DEFAULT_LOCATION.address,
          notes,
          emergency: emergency === "1",
          ...(scheduledAt ? { scheduled_at: scheduledAt.toISOString() } : {}),
          payment_method: payMethod,
          booking_fields: polishFields,
        }),
        netlifyPayload
          ? WebsiteBookings.create({ ...netlifyPayload, booking_fields: polishFields, preferred_date: scheduledAt ? scheduledAt.toISOString().slice(0, 10) : netlifyPayload.preferred_date, preferred_time: scheduledAt ? scheduledAt.toTimeString().slice(0, 5) : netlifyPayload.preferred_time }).then((r) => ({ data: r }))
          : Promise.reject(new Error("no_netlify_payload")),
      ]);

      if (legacyRes.status === "fulfilled") {
        const res: any = legacyRes.value;
        track(FirebaseEvents.BOOKING_CREATED, { booking_id: res.data.booking_id, service_id: serviceId, sub_service_id: selectedSub, price_kobo: res.data.price, emergency: emergency === "1" });
        // Tracking removed — send the customer to their booking history instead.
        setFeedback({
          kind: "success",
          title: "Booking confirmed",
          message: `Your ${serviceLabel} request has been received. We'll reach out shortly.`,
          primary: { label: "View history", onPress: () => { dismissFeedback(); router.replace("/(customer)/history"); } },
          secondary: { label: "Book another", onPress: dismissFeedback },
        });
      } else if (netlifyRes.status === "fulfilled") {
        const id = (netlifyRes.value as any)?.data?.id || "pending";
        track(FirebaseEvents.BOOKING_CREATED, { booking_id: id, service_id: serviceId, sub_service_id: selectedSub, price_kobo: 0, emergency: emergency === "1" });
        setFeedback({
          kind: "success",
          title: "Booking received",
          message: `Your request for ${serviceLabel} has been logged.\nOur dispatch team will reach you shortly.`,
          primary: { label: "View history", onPress: () => { dismissFeedback(); router.replace("/(customer)/history"); } },
          secondary: { label: "Stay here", onPress: dismissFeedback },
        });
      } else {
        const legacyErr = (legacyRes as any).reason;
        const netlifyErr = (netlifyRes as any).reason;
        const msg = legacyErr?.response?.data?.detail || netlifyErr?.response?.data?.error || netlifyErr?.message || "Try again";
        setFeedback({
          kind: "error",
          title: "Booking failed",
          message: String(msg),
          primary: { label: "OK", onPress: dismissFeedback },
        });
      }
    } catch (e: any) {
      setFeedback({
        kind: "error",
        title: "Booking failed",
        message: e?.response?.data?.detail || "Try again",
        primary: { label: "OK", onPress: dismissFeedback },
      });
    }
    setBusy(false);
  };

  if (!service) return <View style={styles.c}><ActivityIndicator color={colors.primary} style={{ marginTop: 80 }} /></View>;

  return (
    <View style={styles.c} testID="booking-screen">
      {/* Compact navy header */}
      <SafeAreaView edges={["top"]} style={styles.hero}>
        <View style={styles.heroTop}>
          <TouchableOpacity onPress={() => router.back()} hitSlop={10} testID="booking-back" style={styles.backBtn}>
            <Ionicons name="chevron-back" size={22} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.heroTitle}>Book service</Text>
          <View style={{ width: 36 }} />
        </View>
        <View style={styles.serviceHead}>
          <View style={styles.serviceIcon}>
            <Ionicons name={serviceIcon(service.id, service.category)} size={26} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.serviceName}>{service.name}</Text>
            <Text style={styles.serviceDesc}>{service.desc}</Text>
          </View>
        </View>
      </SafeAreaView>

      {/* Phase 3 — Booking wizard progress indicator. Stays in-flow under
          the navy hero so the user always sees what stage they're on. */}
      <View style={styles.stepBar} testID="booking-progress">
        {progress.steps.map((s, i) => {
          const isActive = i === progress.activeIdx;
          const isDone = s.done;
          return (
            <View key={s.key} style={styles.stepCol}>
              <View style={styles.stepRow}>
                <View
                  style={[
                    styles.stepDot,
                    isActive && styles.stepDotActive,
                    isDone && !isActive && styles.stepDotDone,
                  ]}
                >
                  {isDone ? (
                    <Ionicons name="checkmark" size={11} color="#FFFFFF" />
                  ) : (
                    <Text style={[styles.stepDotText, isActive && styles.stepDotTextActive]}>{i + 1}</Text>
                  )}
                </View>
                {i < progress.steps.length - 1 ? (
                  <View style={[styles.stepLine, isDone && styles.stepLineDone]} />
                ) : null}
              </View>
              <Text style={[styles.stepLabel, (isActive || isDone) && styles.stepLabelActive]} numberOfLines={1}>
                {s.label}
              </Text>
            </View>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={{ paddingTop: 20, paddingBottom: 140 }} showsVerticalScrollIndicator={false}>
        {/* Price + ETA summary */}
        <View style={styles.outerWrap}>
          <View style={styles.summaryCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.summaryLabel}>ESTIMATED COST</Text>
              <Text style={styles.summaryPrice}>{formatPrice(displayPrice)}</Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={{ flex: 1, alignItems: "flex-end" }}>
              <Text style={styles.summaryLabel}>ETA</Text>
              <Text style={styles.summaryEta}>~{displayEta} min</Text>
            </View>
          </View>
        </View>

        {/* Job type list */}
        {subservices.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>Select job type</Text>
            <View style={styles.list}>
              {subservices.map((sub, i) => {
                const active = selectedSub === sub.id;
                return (
                  <TouchableOpacity
                    key={sub.id}
                    testID={`sub-${sub.id}`}
                    onPress={() => setSelectedSub(sub.id)}
                    activeOpacity={0.6}
                    style={[styles.row, i !== subservices.length - 1 && styles.rowDivider, active && styles.rowActive]}
                  >
                    <View style={[styles.rowRadio, active && styles.rowRadioActive]}>
                      {active && <View style={styles.rowRadioDot} />}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{sub.name}</Text>
                      <Text style={styles.rowSub} numberOfLines={2}>{sub.desc}</Text>
                      <Text style={styles.rowMarket}>Market: {formatPrice(sub.market_low)} – {formatPrice(sub.market_high)}</Text>
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      <Text style={styles.rowPrice}>{formatPrice(sub.price)}</Text>
                      <Text style={styles.rowEta}>~{sub.eta_min} min</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </>
        )}

        {/* Vehicle */}
        <Text style={styles.sectionTitle}>Your vehicle</Text>
        {vehicles.length === 0 ? (
          <View style={styles.outerWrap}>
            <TouchableOpacity testID="add-vehicle-cta" onPress={() => router.push("/(customer)/vehicles")} style={styles.addVehicle}>
              <Ionicons name="add-circle-outline" size={20} color={colors.primary} />
              <Text style={{ color: colors.primary, fontWeight: "700", marginLeft: 8 }}>Add a vehicle</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.list}>
            {vehicles.map((v, i) => {
              const active = selectedVehicle === v.vehicle_id;
              return (
                <TouchableOpacity
                  key={v.vehicle_id}
                  testID={`vehicle-${v.vehicle_id}`}
                  onPress={() => setSelectedVehicle(v.vehicle_id)}
                  activeOpacity={0.6}
                  style={[styles.row, i !== vehicles.length - 1 && styles.rowDivider, active && styles.rowActive]}
                >
                  <View style={[styles.rowRadio, active && styles.rowRadioActive]}>
                    {active && <View style={styles.rowRadioDot} />}
                  </View>
                  <View style={styles.rowIcon}>
                    <Ionicons name="car-outline" size={18} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>{v.year} {v.make} {v.model}</Text>
                    <Text style={styles.rowSub}>{v.plate} · {v.color}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* B — Schedule (date + time) */}
        <Text style={styles.sectionTitle}>When do you need help?</Text>
        <View style={styles.outerWrap}>
          <View style={styles.polishCard}>
            <View style={styles.polishRow}>
              <Ionicons name="calendar-outline" size={18} color={colors.primary} />
              <Text style={styles.polishTitle}>{formatSchedule(scheduledAt)}</Text>
              {scheduledAt ? (
                <TouchableOpacity onPress={clearSchedule} testID="clear-schedule" hitSlop={8}>
                  <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                </TouchableOpacity>
              ) : null}
            </View>
            <View style={styles.scheduleBtns}>
              <TouchableOpacity testID="pick-date" onPress={() => setShowDatePicker(true)} style={styles.scheduleBtn}>
                <Ionicons name="calendar" size={14} color={colors.primary} />
                <Text style={styles.scheduleBtnText}>{scheduledAt ? "Change date" : "Pick a date"}</Text>
              </TouchableOpacity>
              <TouchableOpacity testID="pick-time" onPress={() => setShowTimePicker(true)} style={styles.scheduleBtn}>
                <Ionicons name="time" size={14} color={colors.primary} />
                <Text style={styles.scheduleBtnText}>{scheduledAt ? "Change time" : "Pick a time"}</Text>
              </TouchableOpacity>
            </View>
            {showDatePicker ? (
              <DateTimePicker
                value={scheduledAt || new Date()}
                mode="date"
                minimumDate={new Date()}
                onChange={onPickDate}
                testID="datetime-date"
              />
            ) : null}
            {showTimePicker ? (
              <DateTimePicker
                value={scheduledAt || new Date()}
                mode="time"
                onChange={onPickTime}
                testID="datetime-time"
              />
            ) : null}
          </View>
        </View>

        {/* B — Payment method */}
        <Text style={styles.sectionTitle}>Payment method</Text>
        <View style={styles.outerWrap}>
          <View style={[styles.polishCard, { gap: 8 }]}>
            {PAY_OPTIONS.map((opt) => {
              const active = payMethod === opt.id;
              return (
                <TouchableOpacity
                  key={opt.id}
                  testID={`pay-${opt.id}`}
                  onPress={() => setPayMethod(opt.id)}
                  activeOpacity={0.7}
                  style={[styles.payRow, active && styles.payRowActive]}
                >
                  <View style={[styles.payIcon, active && styles.payIconActive]}>
                    <Ionicons name={opt.icon} size={18} color={active ? colors.onPrimary : colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.payLabel}>{opt.label}</Text>
                    <Text style={styles.paySub}>{opt.sub}</Text>
                  </View>
                  <View style={[styles.radioOuter, active && styles.radioOuterActive]}>
                    {active ? <View style={styles.radioInner} /> : null}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* B — Photos */}
        <Text style={styles.sectionTitle}>Photos (optional)</Text>
        <View style={styles.outerWrap}>
          <View style={styles.polishCard}>
            <Text style={styles.photosHint}>
              Up to {MAX_PHOTOS} photos help the technician prepare. Keep them under {MAX_PHOTO_KB}KB each.
            </Text>
            <View style={styles.photoStrip}>
              {photos.map((p, i) => (
                <View key={i} style={styles.photoThumb}>
                  <Image source={{ uri: p.uri }} style={styles.photoImg} />
                  <TouchableOpacity
                    testID={`remove-photo-${i}`}
                    onPress={() => removePhoto(i)}
                    style={styles.photoRemove}
                    hitSlop={6}
                  >
                    <Ionicons name="close" size={12} color="#fff" />
                  </TouchableOpacity>
                </View>
              ))}
              {photos.length < MAX_PHOTOS ? (
                <TouchableOpacity
                  testID="add-photo"
                  onPress={addPhoto}
                  activeOpacity={0.7}
                  style={styles.photoAdd}
                >
                  <Ionicons name="add" size={26} color={colors.primary} />
                  <Text style={styles.photoAddText}>Add</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        </View>

        {/* Pickup location */}
        <Text style={styles.sectionTitle}>Pickup location</Text>
        <View style={styles.outerWrap}>
          <View style={styles.locCard}>
            <View style={styles.locIcon}>
              <Ionicons name="location" size={20} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.locTitle}>{DEFAULT_LOCATION.address}</Text>
              <Text style={styles.locSub}>GPS auto-detected · {DEFAULT_LOCATION.lat.toFixed(4)}, {DEFAULT_LOCATION.lng.toFixed(4)}</Text>
            </View>
          </View>
        </View>

        {/* Notes */}
        <Text style={styles.sectionTitle}>Notes (optional)</Text>
        {bookingExtras.length > 0 ? (
          <View style={styles.outerWrap}>
            <View style={styles.extrasCard} testID="booking-extras-summary">
              <View style={styles.extrasHead}>
                <Ionicons name="document-text-outline" size={16} color={colors.primary} />
                <Text style={styles.extrasHeadText}>Service details</Text>
              </View>
              {bookingExtras.map((row) => (
                <View key={row.key} style={styles.extrasRow}>
                  <Text style={styles.extrasKey}>{prettyKey(row.key)}</Text>
                  <Text style={styles.extrasVal} numberOfLines={2}>{row.value}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
        <View style={styles.outerWrap}>
          <TextInput
            testID="booking-notes"
            value={notes}
            onChangeText={setNotes}
            placeholder="Describe the issue or any access details..."
            placeholderTextColor={colors.textMuted}
            multiline
            numberOfLines={3}
            style={styles.notesInput}
          />
        </View>
      </ScrollView>

      {/* Sticky confirm bar */}
      <SafeAreaView edges={["bottom"]} style={styles.stickyBar}>
        <View style={styles.stickyInner}>
          <View>
            <Text style={styles.stickyLabel}>Total</Text>
            <Text style={styles.stickyPrice}>{formatPrice(displayPrice)}</Text>
          </View>
          <TouchableOpacity testID="confirm-booking" onPress={confirm} disabled={busy} activeOpacity={0.85} style={styles.confirmBtn}>
            <Text style={styles.confirmText}>{busy ? "BOOKING..." : "Confirm rescue"}</Text>
            <Ionicons name="arrow-forward" size={18} color={colors.onPrimary} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      {/* Cross-platform feedback modal — replaces Alert.alert which is a no-op
          on react-native-web. testID lets the testing agent assert presence. */}
      <Modal
        visible={feedback.kind !== null}
        transparent
        animationType={Platform.OS === "web" ? "fade" : "fade"}
        onRequestClose={dismissFeedback}
      >
        <View style={styles.modalBackdrop} testID="booking-feedback-modal">
          <View style={styles.modalCard}>
            <View style={[styles.modalIcon, feedback.kind === "success" ? styles.modalIconOk : styles.modalIconErr]}>
              <Ionicons
                name={feedback.kind === "success" ? "checkmark" : "alert"}
                size={28}
                color="#fff"
              />
            </View>
            <Text style={styles.modalTitle} testID="booking-feedback-title">{feedback.title}</Text>
            <Text style={styles.modalMsg} testID="booking-feedback-message">{feedback.message}</Text>
            <View style={styles.modalActions}>
              {feedback.secondary ? (
                <TouchableOpacity
                  testID="booking-feedback-secondary"
                  onPress={feedback.secondary.onPress}
                  style={[styles.modalBtn, styles.modalBtnGhost]}
                >
                  <Text style={[styles.modalBtnText, { color: colors.textDim }]}>{feedback.secondary.label}</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                testID="booking-feedback-primary"
                onPress={feedback.primary?.onPress || dismissFeedback}
                style={[styles.modalBtn, styles.modalBtnPrimary]}
              >
                <Text style={[styles.modalBtnText, { color: colors.onPrimary }]}>{feedback.primary?.label || "OK"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  // Phase 5 extras card
  extrasCard: { backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.borderSoft, padding: 14, gap: 10, marginBottom: 8 },
  extrasHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  extrasHeadText: { color: colors.primary, fontSize: 11, fontWeight: "900", letterSpacing: 1, textTransform: "uppercase" },
  extrasRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12 },
  extrasKey: { color: colors.textDim, fontSize: 12, fontWeight: "700", flexShrink: 0, maxWidth: "45%" },
  extrasVal: { color: colors.text, fontSize: 13, fontWeight: "700", flex: 1, textAlign: "right" },
  // Hero
  hero: { backgroundColor: colors.primary, paddingHorizontal: 16, paddingBottom: 24 },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 4 },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" },
  heroTitle: { color: "#fff", fontSize: 16, fontWeight: "700" },
  serviceHead: { flexDirection: "row", alignItems: "center", marginTop: 22, gap: 14 },
  serviceIcon: { width: 52, height: 52, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" },
  serviceName: { color: "#fff", fontSize: 22, fontWeight: "800", letterSpacing: -0.4 },
  serviceDesc: { color: "rgba(255,255,255,0.78)", fontSize: 13, marginTop: 2 },

  outerWrap: { paddingHorizontal: 20 },
  summaryCard: { flexDirection: "row", backgroundColor: colors.surface, padding: 18, borderRadius: 16, borderWidth: 1, borderColor: colors.border, alignItems: "center" },
  summaryLabel: { color: colors.textDim, fontSize: 10, fontWeight: "800", letterSpacing: 1.2 },
  summaryPrice: { color: colors.text, fontSize: 24, fontWeight: "900", marginTop: 4, letterSpacing: -0.5 },
  summaryEta: { color: colors.primary, fontSize: 24, fontWeight: "900", marginTop: 4 },
  summaryDivider: { width: 1, height: 36, backgroundColor: colors.border, marginHorizontal: 16 },

  sectionTitle: { color: colors.textDim, fontSize: 11, fontWeight: "800", letterSpacing: 1.5, marginTop: 22, marginBottom: 8, marginHorizontal: 24 },
  list: { marginHorizontal: 20, backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.borderSoft, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 14, gap: 12 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  rowActive: { backgroundColor: colors.primarySoft },
  rowRadio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  rowRadioActive: { borderColor: colors.primary, borderWidth: 2 },
  rowRadioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  rowIcon: { width: 32, height: 32, borderRadius: 8, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  rowTitle: { color: colors.text, fontSize: 14, fontWeight: "700" },
  rowSub: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  rowMarket: { color: colors.textMuted, fontSize: 11, marginTop: 4 },
  rowPrice: { color: colors.text, fontSize: 14, fontWeight: "800" },
  rowEta: { color: colors.textMuted, fontSize: 11, marginTop: 2 },

  addVehicle: { flexDirection: "row", alignItems: "center", justifyContent: "center", padding: 16, borderRadius: 14, borderWidth: 1, borderColor: colors.primary, borderStyle: "dashed", backgroundColor: colors.primarySoft },

  locCard: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.border, gap: 12 },
  locIcon: { width: 38, height: 38, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  locTitle: { color: colors.text, fontSize: 14, fontWeight: "700" },
  locSub: { color: colors.textDim, fontSize: 11, marginTop: 2 },

  notesInput: { backgroundColor: colors.surface, padding: 14, borderRadius: 12, color: colors.text, borderWidth: 1, borderColor: colors.border, fontSize: 14, minHeight: 80, textAlignVertical: "top" },

  stickyBar: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  stickyInner: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingTop: 12, paddingBottom: 4, gap: 16 },
  stickyLabel: { color: colors.textDim, fontSize: 11, fontWeight: "700", letterSpacing: 1 },
  stickyPrice: { color: colors.text, fontSize: 20, fontWeight: "900", marginTop: 2 },
  confirmBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: colors.primary, paddingVertical: 14, borderRadius: 100 },
  confirmText: { color: colors.onPrimary, fontWeight: "800", fontSize: 15 },

  // Cross-platform feedback modal (replaces Alert.alert which is web-broken).
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: "center", alignItems: "center", padding: 28 },
  modalCard: { width: "100%", maxWidth: 360, backgroundColor: colors.surface, borderRadius: 20, paddingHorizontal: 22, paddingTop: 26, paddingBottom: 18, alignItems: "center", borderWidth: 1, borderColor: colors.borderSoft },
  modalIcon: { width: 56, height: 56, borderRadius: 28, justifyContent: "center", alignItems: "center", marginBottom: 12 },
  modalIconOk: { backgroundColor: "#1ABC9C" },
  modalIconErr: { backgroundColor: "#E74C3C" },
  modalTitle: { color: colors.text, fontSize: 18, fontWeight: "900", textAlign: "center", letterSpacing: -0.3 },
  modalMsg: { color: colors.textDim, fontSize: 14, textAlign: "center", lineHeight: 20, marginTop: 8 },
  modalActions: { flexDirection: "row", gap: 10, marginTop: 18, width: "100%" },
  modalBtn: { flex: 1, paddingVertical: 12, borderRadius: 100, alignItems: "center", justifyContent: "center" },
  // B — Mobile booking polish (Schedule + Payment + Photos)
  polishCard: { backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.borderSoft, padding: 16, gap: 12 },
  polishRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  polishTitle: { flex: 1, color: colors.text, fontSize: 14, fontWeight: "800" },
  scheduleBtns: { flexDirection: "row", gap: 8 },
  scheduleBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 10, borderRadius: 100, backgroundColor: colors.primarySoft },
  scheduleBtnText: { color: colors.primary, fontSize: 12, fontWeight: "800" },
  payRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 12, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.borderSoft },
  payRowActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  payIcon: { width: 36, height: 36, borderRadius: 10, justifyContent: "center", alignItems: "center", backgroundColor: colors.primarySoft },
  payIconActive: { backgroundColor: colors.primary },
  payLabel: { color: colors.text, fontSize: 14, fontWeight: "800" },
  paySub: { color: colors.textDim, fontSize: 11, marginTop: 1 },
  radioOuter: { width: 18, height: 18, borderRadius: 100, borderWidth: 2, borderColor: colors.borderSoft, justifyContent: "center", alignItems: "center" },
  radioOuterActive: { borderColor: colors.primary },
  radioInner: { width: 8, height: 8, borderRadius: 100, backgroundColor: colors.primary },
  photosHint: { color: colors.textDim, fontSize: 12, lineHeight: 17 },
  photoStrip: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  photoThumb: { width: 84, height: 84, borderRadius: 10, overflow: "hidden", position: "relative" },
  photoImg: { width: "100%", height: "100%" },
  photoRemove: { position: "absolute", top: 4, right: 4, width: 20, height: 20, borderRadius: 100, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "center", alignItems: "center" },
  photoAdd: { width: 84, height: 84, borderRadius: 10, borderWidth: 2, borderColor: colors.borderSoft, borderStyle: "dashed", justifyContent: "center", alignItems: "center", gap: 2 },
  photoAddText: { color: colors.primary, fontSize: 11, fontWeight: "700" },

  /* Phase 3 — Booking progress stepper */
  stepBar: {
    flexDirection: "row", alignItems: "flex-start",
    paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14,
    backgroundColor: colors.surface,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  stepCol: { flex: 1, alignItems: "center" },
  stepRow: { flexDirection: "row", alignItems: "center", width: "100%" },
  stepDot: {
    width: 22, height: 22, borderRadius: 11,
    borderWidth: 1.5, borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center", justifyContent: "center",
    marginLeft: "auto", marginRight: "auto",
  },
  stepDotActive: { borderColor: colors.primary, backgroundColor: colors.surface },
  stepDotDone:   { borderColor: colors.primary, backgroundColor: colors.primary },
  stepDotText:       { color: colors.textMuted, fontSize: 10, fontWeight: "900" },
  stepDotTextActive: { color: colors.primary },
  stepLine: {
    position: "absolute", left: "50%", right: "-50%", top: 10, height: 2,
    backgroundColor: colors.border, zIndex: -1,
  },
  stepLineDone: { backgroundColor: colors.primary },
  stepLabel:       { color: colors.textMuted, fontSize: 9.5, fontWeight: "800", marginTop: 5, letterSpacing: 0.4 },
  stepLabelActive: { color: colors.primary },
});

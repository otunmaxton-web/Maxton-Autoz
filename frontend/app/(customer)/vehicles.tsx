import { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api, colors } from "@/src/api";
import { Vehicles as WebVehicles } from "@/src/services/website";

// 2026-Q2 Phase 2a (bridge): FastAPI remains the primary source for the
// emergency-rescue flow (it owns vehicle_ids, provider matching, kobo
// pricing). On every successful create we ALSO best-effort mirror the row
// into the website's Postgres (`/api/vehicles`) so the same garage shows up
// on maxtonautoz.com /dashboard/vehicles. The mirror is fire-and-forget --
// if it fails, the rescue flow keeps working uninterrupted.
type Vehicle = {
  vehicle_id: string;
  year: number;
  make: string;
  model: string;
  color: string;
  plate: string;
};

const COLOR_SWATCHES = ["#0A2540", "#D03A2D", "#3D8AE8", "#1E7A4A", "#6B6B72", "#F1F4F8"];

export default function Vehicles() {
  const router = useRouter();
  const [list, setList] = useState<Vehicle[]>([]);
  const [form, setForm] = useState({ make: "", model: "", year: "", color: "", plate: "" });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      // Session B.2b — FastAPI first (rescue-specific fields like `vehicle_id`,
      // `year:int`), then Netlify Postgres normalized to the same shape as
      // a fallback so the garage isn't empty when FastAPI is unreachable.
      const [fastR, netR] = await Promise.all([
        api.get("/vehicles").then((r) => (r.data?.vehicles || []) as Vehicle[]).catch(() => [] as Vehicle[]),
        WebVehicles.list().catch(() => []),
      ]);
      const netNorm: Vehicle[] = netR.map((v: any) => ({
        vehicle_id: v.id, make: v.make, model: v.model,
        year: v.year_int || parseInt(v.year, 10) || 0, color: v.color || "—", plate: v.plate,
      }));
      // Prefer FastAPI; deduplicate by plate.
      const combined = [...fastR];
      const plates = new Set(fastR.map(x => (x.plate || "").toUpperCase()));
      for (const v of netNorm) if (v.plate && !plates.has(v.plate.toUpperCase())) combined.push(v);
      setList(combined);
    } catch {}
    setLoading(false);
    setRefreshing(false);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const add = async () => {
    if (!form.make.trim() || !form.model.trim() || !form.year.trim() || !form.plate.trim()) {
      Alert.alert("Missing details", "Make, model, year and plate are required.");
      return;
    }
    const yr = parseInt(form.year, 10);
    if (isNaN(yr) || yr < 1980 || yr > new Date().getFullYear() + 1) {
      Alert.alert("Invalid year", "Please enter a valid 4-digit year.");
      return;
    }
    setSaving(true);
    try {
      // Session B.2b post-hotfix: Netlify Postgres is now the primary source
      // of truth for the customer garage. FastAPI/Mongo becomes a best-effort
      // mirror so legacy rescue-booking flows still see the same vehicles.
      // The APK could not authenticate against FastAPI (JWTs are Netlify-
      // issued) — user report "Missing or malformed auth token" on Add.
      await WebVehicles.create({
        make: form.make.trim(),
        model: form.model.trim(),
        year: String(yr),
        plate: form.plate.trim().toUpperCase(),
        color: form.color.trim() || "—",
        notes: "",
      });

      // Best-effort mirror to FastAPI/Mongo — fire-and-forget. Any failure
      // (auth, network, endpoint retirement) is silent because the primary
      // write already succeeded on Postgres.
      api.post("/vehicles", {
        make: form.make.trim(),
        model: form.model.trim(),
        year: yr,
        color: form.color.trim() || "—",
        plate: form.plate.trim().toUpperCase(),
      }).catch((err) => {
        // eslint-disable-next-line no-console
        console.log("[vehicles] FastAPI mirror skipped:", err?.message || err);
      });

      setForm({ make: "", model: "", year: "", color: "", plate: "" });
      load();
    } catch (e: any) {
      const detail =
        e?.response?.data?.error ||
        e?.response?.data?.detail ||
        e?.message ||
        "Try again in a moment.";
      Alert.alert("Could not save", detail);
    }
    setSaving(false);
  };

  const confirmDelete = (v: Vehicle) => {
    Alert.alert(
      "Remove vehicle?",
      `${v.year} ${v.make} ${v.model} (${v.plate}) will be removed from your garage.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            try {
              // Prefer Netlify Postgres (auth-aware). FastAPI mirror is fire-
              // and-forget. `vehicle_id` here is the Netlify id (string) when
              // the row came from Postgres, otherwise the legacy FastAPI id.
              await WebVehicles.remove(String(v.vehicle_id)).catch(() =>
                api.delete(`/vehicles/${v.vehicle_id}`),
              );
              api.delete(`/vehicles/${v.vehicle_id}`).catch(() => {});
              load();
            } catch {
              Alert.alert("Error", "Could not remove vehicle.");
            }
          },
        },
      ],
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID="vehicles-screen">
      {/* Hero */}
      <SafeAreaView edges={["top"]} style={styles.hero}>
        <View style={styles.heroTop}>
          <TouchableOpacity testID="nav-back" onPress={() => router.back()} style={styles.iconBtn} activeOpacity={0.7}>
            <Ionicons name="chevron-back" size={22} color="#fff" />
          </TouchableOpacity>
          <View style={styles.brandCircle}>
            <Ionicons name="car-sport" size={18} color="#fff" />
          </View>
        </View>
        <Text style={styles.heroTitle}>My garage</Text>
        <Text style={styles.heroSub}>
          Save your vehicles for one-tap rescue dispatch & accurate quotes.
        </Text>
        <View style={styles.heroStatRow}>
          <View style={styles.heroStatPill}>
            <Ionicons name="car-outline" size={14} color="#fff" />
            <Text style={styles.heroStatText}>
              {list.length} {list.length === 1 ? "vehicle" : "vehicles"} saved
            </Text>
          </View>
        </View>
      </SafeAreaView>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={{ paddingTop: 20, paddingBottom: 60 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
              tintColor={colors.textDim}
            />
          }
        >
          <Text style={styles.sectionTitle}>VEHICLES</Text>
          {loading ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: 12 }} />
          ) : list.length === 0 ? (
            <View style={styles.outerWrap}>
              <View style={styles.emptyCard}>
                <View style={styles.emptyIcon}>
                  <Ionicons name="car-outline" size={28} color={colors.primary} />
                </View>
                <Text style={styles.emptyTitle}>No vehicles yet</Text>
                <Text style={styles.emptySub}>
                  Add your vehicle below — it streamlines dispatch when you need help.
                </Text>
              </View>
            </View>
          ) : (
            <View style={styles.list}>
              {list.map((v, i) => (
                <View
                  key={v.vehicle_id}
                  testID={`vehicle-${v.vehicle_id}`}
                  style={[styles.row, i !== list.length - 1 && styles.rowDivider]}
                >
                  <View style={styles.rowIcon}>
                    <Ionicons name="car-sport" size={20} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <Text style={styles.rowTitle}>
                        {v.year} {v.make} {v.model}
                      </Text>
                      {i === 0 && (
                        <View style={styles.primaryPill}>
                          <Text style={styles.primaryPillText}>PRIMARY</Text>
                        </View>
                      )}
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 }}>
                      <View style={styles.plateChip}>
                        <Text style={styles.plateText}>{v.plate}</Text>
                      </View>
                      <Text style={styles.rowSub}>· {v.color}</Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    testID={`del-${v.vehicle_id}`}
                    onPress={() => confirmDelete(v)}
                    style={styles.deleteBtn}
                    activeOpacity={0.7}
                    hitSlop={{ top: 10, right: 10, bottom: 10, left: 10 }}
                  >
                    <Ionicons name="trash-outline" size={18} color={colors.emergency} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}

          <Text style={styles.sectionTitle}>ADD A VEHICLE</Text>
          <View style={styles.outerWrap}>
            <View style={styles.formCard}>
              <View style={styles.fieldRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>MAKE</Text>
                  <TextInput
                    testID="form-make"
                    placeholder="Toyota"
                    placeholderTextColor={colors.textMuted}
                    style={styles.input}
                    value={form.make}
                    onChangeText={(t) => setForm((s) => ({ ...s, make: t }))}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>MODEL</Text>
                  <TextInput
                    testID="form-model"
                    placeholder="Corolla"
                    placeholderTextColor={colors.textMuted}
                    style={styles.input}
                    value={form.model}
                    onChangeText={(t) => setForm((s) => ({ ...s, model: t }))}
                  />
                </View>
              </View>

              <View style={styles.fieldRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>YEAR</Text>
                  <TextInput
                    testID="form-year"
                    placeholder="2022"
                    placeholderTextColor={colors.textMuted}
                    style={styles.input}
                    value={form.year}
                    onChangeText={(t) => setForm((s) => ({ ...s, year: t.replace(/[^0-9]/g, "").slice(0, 4) }))}
                    keyboardType="number-pad"
                    maxLength={4}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>COLOR</Text>
                  <TextInput
                    testID="form-color"
                    placeholder="Silver"
                    placeholderTextColor={colors.textMuted}
                    style={styles.input}
                    value={form.color}
                    onChangeText={(t) => setForm((s) => ({ ...s, color: t }))}
                  />
                </View>
              </View>

              <View style={styles.swatchRow}>
                {COLOR_SWATCHES.map((c) => (
                  <TouchableOpacity
                    key={c}
                    onPress={() => setForm((s) => ({ ...s, color: c === "#F1F4F8" ? "White" : c === "#0A2540" ? "Navy" : c === "#D03A2D" ? "Red" : c === "#3D8AE8" ? "Blue" : c === "#1E7A4A" ? "Green" : "Grey" }))}
                    style={[styles.swatch, { backgroundColor: c }, c === "#F1F4F8" && { borderWidth: 1, borderColor: colors.border }]}
                    activeOpacity={0.7}
                  />
                ))}
              </View>

              <Text style={styles.label}>PLATE NUMBER</Text>
              <TextInput
                testID="form-plate"
                placeholder="LAG-123-XY"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, styles.plateInput]}
                value={form.plate}
                onChangeText={(t) => setForm((s) => ({ ...s, plate: t.toUpperCase() }))}
                autoCapitalize="characters"
                maxLength={12}
              />

              <TouchableOpacity
                testID="add-vehicle-submit"
                style={[styles.submitBtn, (saving || !form.make || !form.model || !form.year || !form.plate) && { opacity: 0.6 }]}
                onPress={add}
                disabled={saving}
                activeOpacity={0.85}
              >
                {saving ? (
                  <ActivityIndicator color={colors.onPrimary} />
                ) : (
                  <>
                    <Ionicons name="add" size={20} color={colors.onPrimary} />
                    <Text style={styles.submitText}>Add vehicle</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.trust}>
            <Ionicons name="shield-checkmark-outline" size={14} color={colors.textMuted} />
            <Text style={styles.trustText}>Vehicle data stays private · only used to match the right rescue</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.primary, paddingHorizontal: 20, paddingBottom: 22 },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  brandCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitle: { color: "#fff", fontSize: 28, fontWeight: "900", letterSpacing: -0.6, marginTop: 18 },
  heroSub: { color: "rgba(255,255,255,0.78)", fontSize: 13, marginTop: 6, lineHeight: 18, maxWidth: 320 },
  heroStatRow: { flexDirection: "row", gap: 8, marginTop: 14 },
  heroStatPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 100,
    backgroundColor: "rgba(255,255,255,0.15)",
  },
  heroStatText: { color: "#fff", fontSize: 12, fontWeight: "700" },

  sectionTitle: {
    color: colors.textDim,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.5,
    marginTop: 22,
    marginBottom: 10,
    marginHorizontal: 24,
  },
  outerWrap: { paddingHorizontal: 20 },

  // List
  list: {
    marginHorizontal: 20,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    overflow: "hidden",
  },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 14, gap: 12 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: { color: colors.text, fontSize: 14, fontWeight: "800" },
  rowSub: { color: colors.textDim, fontSize: 12 },
  plateChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  plateText: { color: colors.text, fontSize: 11, fontWeight: "800", letterSpacing: 0.8 },
  primaryPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: colors.primary,
  },
  primaryPillText: { color: colors.onPrimary, fontSize: 9, fontWeight: "900", letterSpacing: 1 },
  deleteBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceAlt,
  },

  // Empty state
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    padding: 22,
    alignItems: "center",
    gap: 8,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: "800" },
  emptySub: { color: colors.textDim, fontSize: 13, textAlign: "center", lineHeight: 18, maxWidth: 280 },

  // Form
  formCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    padding: 16,
  },
  fieldRow: { flexDirection: "row", gap: 12 },
  label: {
    color: colors.textDim,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.2,
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    backgroundColor: colors.surfaceAlt,
    color: colors.text,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === "ios" ? 12 : 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    fontSize: 14,
    fontWeight: "600",
  },
  plateInput: { letterSpacing: 1.2, fontWeight: "800" },
  swatchRow: { flexDirection: "row", gap: 10, marginTop: 10 },
  swatch: { width: 28, height: 28, borderRadius: 14 },

  submitBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.primary,
    height: 50,
    borderRadius: 100,
    marginTop: 18,
  },
  submitText: { color: colors.onPrimary, fontWeight: "800", fontSize: 14, letterSpacing: 0.3 },

  trust: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    marginTop: 22,
    paddingHorizontal: 20,
  },
  trustText: { color: colors.textMuted, fontSize: 11, letterSpacing: 0.3 },
});

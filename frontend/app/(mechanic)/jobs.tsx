import { useCallback, useEffect, useState } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView, RefreshControl,
  ActivityIndicator, Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/src/api";
import { Jobs, Mechanics, type MechanicProfile, type MechanicJob } from "@/src/services/website";

/**
 * Mechanic active jobs screen.
 *
 * Shows the mechanic's current working set (offered/accepted/started)
 * and lets them act on each job inline. Tapping a job opens the detail
 * route /(mechanic)/job/[id] for full context + location actions.
 */

function statusColor(s: string) {
  if (s === "offered") return colors.primary;
  if (s === "accepted") return "#2D8C46";
  if (s === "started") return colors.emergency;
  return colors.textDim;
}
function statusLabel(s: string) {
  return s.replace("_", " ").toUpperCase();
}
function kobo(n: number | null | undefined) {
  if (n == null) return "—";
  return `\u20A6${(n / 100).toLocaleString()}`;
}

export default function MechanicJobsScreen() {
  const router = useRouter();
  const [profile, setProfile] = useState<MechanicProfile | null>(null);
  const [jobs, setJobs] = useState<MechanicJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actingId, setActingId] = useState("");

  const load = useCallback(async () => {
    try {
      const [p, j] = await Promise.all([
        Mechanics.me().catch(() => null),
        Jobs.mine("active").catch(() => []),
      ]);
      setProfile(p);
      setJobs(j);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const act = async (job: MechanicJob, action: "accept" | "decline" | "start" | "complete") => {
    setActingId(job.id);
    try {
      await Jobs.action(Number(job.id), action);
      await load();
    } catch (e: any) {
      Alert.alert("Action failed", e?.response?.data?.error || e?.message || "Try again");
    } finally {
      setActingId("");
    }
  };

  // Onboarding gate: mechanic exists but pending approval -> show "awaiting approval".
  if (!loading && (!profile || profile.status === "pending")) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }} testID="mechanic-pending">
        <SafeAreaView edges={["top"]} style={styles.hero}>
          <Text style={styles.heroTitle}>Welcome, partner</Text>
          <Text style={styles.heroSub}>Your mechanic application is being reviewed.</Text>
        </SafeAreaView>
        <View style={{ padding: 24 }}>
          <View style={styles.pendingCard}>
            <Ionicons name="hourglass-outline" size={36} color={colors.primary} />
            <Text style={styles.pendingTitle}>Pending approval</Text>
            <Text style={styles.pendingSub}>
              Our operations team is reviewing your credentials. You will receive
              a notification once approved and can start accepting jobs.
            </Text>
            {!profile && (
              <TouchableOpacity
                style={styles.applyBtn}
                onPress={() => router.push("/(mechanic)/onboarding")}
                testID="mechanic-onboard-cta"
              >
                <Text style={styles.applyBtnText}>Complete onboarding</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID="mechanic-jobs">
      <SafeAreaView edges={["top"]} style={styles.hero}>
        <View style={styles.heroTop}>
          <View>
            <Text style={styles.heroTitle}>Active jobs</Text>
            <Text style={styles.heroSub}>{jobs.length} job{jobs.length === 1 ? "" : "s"} in flight</Text>
          </View>
          <View style={[styles.statusDot, { backgroundColor: profile?.online ? "#34D399" : "#9CA3AF" }]} />
        </View>
      </SafeAreaView>

      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.textDim} />}
      >
        {loading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 32 }} />
        ) : jobs.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="checkmark-done-outline" size={42} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>All clear</Text>
            <Text style={styles.emptySub}>No active jobs right now. Stay online and a dispatcher will route something your way.</Text>
          </View>
        ) : (
          jobs.map((job) => (
            <View key={job.id} testID={`job-${job.id}`} style={styles.card}>
              <View style={styles.cardHead}>
                <View>
                  <Text style={styles.cardTitle}>{job.booking?.service || "Service"}</Text>
                  <Text style={styles.cardSub} numberOfLines={1}>
                    {job.booking?.customer_name || "Customer"} · {kobo(job.booking?.price_kobo)}
                  </Text>
                </View>
                <View style={[styles.pill, { borderColor: statusColor(job.status) }]}>
                  <Text style={[styles.pillText, { color: statusColor(job.status) }]}>{statusLabel(job.status)}</Text>
                </View>
              </View>
              {job.booking?.address ? (
                <View style={styles.metaRow}>
                  <Ionicons name="location-outline" size={14} color={colors.textDim} />
                  <Text style={styles.metaText} numberOfLines={2}>{job.booking.address}</Text>
                </View>
              ) : null}
              {job.booking?.customer_phone ? (
                <View style={styles.metaRow}>
                  <Ionicons name="call-outline" size={14} color={colors.textDim} />
                  <Text style={styles.metaText}>{job.booking.customer_phone}</Text>
                </View>
              ) : null}

              <View style={styles.actionsRow}>
                {job.status === "offered" && (
                  <>
                    <TouchableOpacity
                      testID={`accept-${job.id}`}
                      disabled={actingId === job.id}
                      style={[styles.btn, styles.btnPrimary]}
                      onPress={() => act(job, "accept")}
                    >
                      <Text style={styles.btnPrimaryText}>{actingId === job.id ? "…" : "Accept"}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      testID={`decline-${job.id}`}
                      disabled={actingId === job.id}
                      style={[styles.btn, styles.btnSecondary]}
                      onPress={() => act(job, "decline")}
                    >
                      <Text style={styles.btnSecondaryText}>Decline</Text>
                    </TouchableOpacity>
                  </>
                )}
                {job.status === "accepted" && (
                  <TouchableOpacity
                    testID={`start-${job.id}`}
                    disabled={actingId === job.id}
                    style={[styles.btn, styles.btnPrimary]}
                    onPress={() => act(job, "start")}
                  >
                    <Text style={styles.btnPrimaryText}>{actingId === job.id ? "…" : "Start job"}</Text>
                  </TouchableOpacity>
                )}
                {job.status === "started" && (
                  <TouchableOpacity
                    testID={`complete-${job.id}`}
                    disabled={actingId === job.id}
                    style={[styles.btn, styles.btnPrimary]}
                    onPress={() => act(job, "complete")}
                  >
                    <Text style={styles.btnPrimaryText}>{actingId === job.id ? "…" : "Complete"}</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.primary, paddingHorizontal: 20, paddingBottom: 22 },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 8 },
  heroTitle: { color: "#fff", fontSize: 24, fontWeight: "900", letterSpacing: -0.6 },
  heroSub: { color: "rgba(255,255,255,0.78)", fontSize: 13, marginTop: 4 },
  statusDot: { width: 12, height: 12, borderRadius: 6 },

  card: { backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.borderSoft, padding: 14, marginBottom: 12 },
  cardHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  cardTitle: { color: colors.text, fontWeight: "800", fontSize: 15 },
  cardSub: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 100, borderWidth: 1 },
  pillText: { fontSize: 9, fontWeight: "900", letterSpacing: 0.6 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 },
  metaText: { color: colors.textDim, fontSize: 12, flex: 1 },

  actionsRow: { flexDirection: "row", gap: 8, marginTop: 14 },
  btn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 100, flex: 1, alignItems: "center" },
  btnPrimary: { backgroundColor: colors.primary },
  btnPrimaryText: { color: colors.onPrimary, fontWeight: "800", fontSize: 13 },
  btnSecondary: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceAlt },
  btnSecondaryText: { color: colors.text, fontWeight: "700", fontSize: 13 },

  empty: { padding: 40, alignItems: "center", gap: 8 },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: "800", marginTop: 6 },
  emptySub: { color: colors.textDim, fontSize: 13, textAlign: "center", lineHeight: 18 },

  pendingCard: { backgroundColor: colors.surface, padding: 24, borderRadius: 16, borderWidth: 1, borderColor: colors.borderSoft, alignItems: "center", gap: 8 },
  pendingTitle: { color: colors.text, fontSize: 17, fontWeight: "800", marginTop: 8 },
  pendingSub: { color: colors.textDim, fontSize: 13, textAlign: "center", lineHeight: 18, marginTop: 4 },
  applyBtn: { backgroundColor: colors.primary, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 100, marginTop: 14 },
  applyBtnText: { color: colors.onPrimary, fontWeight: "800" },
});

import { useCallback, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, ActivityIndicator, Alert, Linking } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/src/api";
import { Pro, kobo, type ProJob } from "@/src/services/website";

const STATUS_STYLE: Record<string, { bg: string; fg: string; label: string }> = {
  offered: { bg: "#fef3c7", fg: "#92400e", label: "NEW" },
  accepted: { bg: "#dbeafe", fg: "#1e40af", label: "ACCEPTED" },
  en_route: { bg: "#e0e7ff", fg: "#3730a3", label: "EN ROUTE" },
  arrived: { bg: "#ede9fe", fg: "#5b21b6", label: "ARRIVED" },
  started: { bg: "#dcfce7", fg: "#14532d", label: "WORKING" },
  completed: { bg: "#d1fae5", fg: "#065f46", label: "DONE" },
  declined: { bg: "#fee2e2", fg: "#991b1b", label: "DECLINED" },
  cancelled: { bg: "#f3f4f6", fg: "#4b5563", label: "CANCELLED" },
};

export default function ProJobs() {
  const [jobs, setJobs] = useState<ProJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actingId, setActingId] = useState<number | null>(null);
  const [filter, setFilter] = useState<string>("active");

  const load = useCallback(async () => {
    try {
      const rows = await Pro.jobs();
      setJobs(rows);
    } catch (e: any) {
      // eslint-disable-next-line no-console
      console.warn("[ProJobs] load", e?.message || e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const act = async (job: ProJob, action: "accept" | "decline" | "en_route" | "arrived" | "start" | "complete" | "cancel") => {
    if (action === "decline" || action === "cancel") {
      // Confirm before destructive.
      // eslint-disable-next-line no-alert
      const ok = typeof window !== "undefined" ? window.confirm(`${action === "decline" ? "Decline" : "Cancel"} job #${job.job_id}?`) : true;
      if (!ok) return;
    }
    setActingId(job.job_id);
    try {
      const r = await Pro.jobAction(job.job_id, action);
      Alert.alert("Updated", `Job status: ${r.status}`);
      await load();
    } catch (e: any) {
      Alert.alert("Error", e?.response?.data?.error || "Failed to update job");
    } finally {
      setActingId(null);
    }
  };

  const filtered = jobs.filter((j) => {
    if (filter === "active") return ["offered", "accepted", "en_route", "arrived", "started"].includes(j.status);
    if (filter === "completed") return j.status === "completed";
    return true;
  });

  if (loading) return <SafeAreaView style={s.c}><View style={s.center}><ActivityIndicator color={colors.warning} /></View></SafeAreaView>;

  return (
    <SafeAreaView style={s.c} testID="pro-jobs">
      <View style={s.header}>
        <Text style={s.h1}>Jobs</Text>
        <View style={s.filterRow}>
          {["active", "completed", "all"].map(f => (
            <TouchableOpacity key={f} testID={`pro-jobs-filter-${f}`} onPress={() => setFilter(f)} style={[s.filterBtn, filter === f && s.filterBtnActive]}>
              <Text style={[s.filterText, filter === f && { color: "#fff" }]}>{f.toUpperCase()}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.warning} />}>
        {filtered.length === 0 ? (
          <View style={s.empty}>
            <Ionicons name="clipboard-outline" size={44} color={colors.textDim} />
            <Text style={s.emptyText}>No {filter === "all" ? "" : filter + " "}jobs yet.</Text>
            <Text style={s.emptySub}>Go online from the Home tab to start receiving requests.</Text>
          </View>
        ) : filtered.map((job) => {
          const st = STATUS_STYLE[job.status] || STATUS_STYLE.offered;
          return (
            <View key={job.job_id} style={s.card} testID={`pro-job-${job.job_id}`}>
              <View style={s.cardHead}>
                <Text style={s.jobId}>#{job.job_id}</Text>
                <View style={[s.pill, { backgroundColor: st.bg }]}>
                  <Text style={[s.pillText, { color: st.fg }]}>{st.label}</Text>
                </View>
              </View>
              <Text style={s.custName}>{job.customer_name || "Customer"}</Text>
              <View style={s.row}><Ionicons name="call-outline" size={13} color={colors.textDim} /><Text style={s.rowText}>{job.customer_phone || "—"}</Text></View>
              <View style={s.row}><Ionicons name="car-outline" size={13} color={colors.textDim} /><Text style={s.rowText}>{[job.vehicle_year, job.vehicle_make, job.vehicle_model].filter(Boolean).join(" ")} · {job.service}</Text></View>
              <View style={s.row}><Ionicons name="location-outline" size={13} color={colors.textDim} /><Text style={s.rowText} numberOfLines={2}>{job.address || job.location || "No location"}</Text></View>
              {job.booking_notes ? <Text style={s.notes}>“{job.booking_notes}”</Text> : null}

              <View style={s.priceRow}>
                <View>
                  <Text style={s.priceLabel}>YOUR PAYOUT</Text>
                  <Text style={s.priceValue}>{kobo(job.expected_payout_kobo)}</Text>
                </View>
                <View>
                  <Text style={s.priceLabelR}>PLATFORM FEE</Text>
                  <Text style={s.priceValueR}>{kobo(job.platform_fee_kobo)}</Text>
                </View>
              </View>

              {/* Action buttons based on status */}
              <View style={s.actions}>
                {job.status === "offered" && (
                  <>
                    <TouchableOpacity testID={`pro-job-decline-${job.job_id}`} disabled={actingId === job.job_id} onPress={() => act(job, "decline")} style={[s.btn, s.btnGhost]}><Text style={s.btnGhostText}>Decline</Text></TouchableOpacity>
                    <TouchableOpacity testID={`pro-job-accept-${job.job_id}`} disabled={actingId === job.job_id} onPress={() => act(job, "accept")} style={[s.btn, s.btnPrimary]}><Text style={s.btnPrimaryText}>{actingId === job.job_id ? "…" : "Accept"}</Text></TouchableOpacity>
                  </>
                )}
                {job.status === "accepted" && (
                  <TouchableOpacity disabled={actingId === job.job_id} onPress={() => act(job, "en_route")} style={[s.btn, s.btnPrimary]}><Text style={s.btnPrimaryText}>I&apos;m on my way</Text></TouchableOpacity>
                )}
                {job.status === "en_route" && (
                  <TouchableOpacity disabled={actingId === job.job_id} onPress={() => act(job, "arrived")} style={[s.btn, s.btnPrimary]}><Text style={s.btnPrimaryText}>I&apos;ve arrived</Text></TouchableOpacity>
                )}
                {job.status === "arrived" && (
                  <TouchableOpacity disabled={actingId === job.job_id} onPress={() => act(job, "start")} style={[s.btn, s.btnPrimary]}><Text style={s.btnPrimaryText}>Start work</Text></TouchableOpacity>
                )}
                {job.status === "started" && (
                  <TouchableOpacity disabled={actingId === job.job_id} onPress={() => act(job, "complete")} style={[s.btn, s.btnPrimary]}><Text style={s.btnPrimaryText}>Complete</Text></TouchableOpacity>
                )}
                {["accepted", "en_route", "arrived", "started"].includes(job.status) && job.customer_phone ? (
                  <TouchableOpacity onPress={() => Linking.openURL(`tel:${job.customer_phone}`)} style={[s.btn, s.btnGhost]}><Ionicons name="call" size={14} color={colors.text} /></TouchableOpacity>
                ) : null}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8, borderBottomWidth: 1, borderColor: colors.borderSoft },
  h1: { color: colors.text, fontSize: 24, fontWeight: "800" },
  filterRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  filterBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 100, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  filterBtnActive: { backgroundColor: colors.warning, borderColor: colors.warning },
  filterText: { color: colors.textDim, fontWeight: "800", fontSize: 10, letterSpacing: 1 },
  empty: { alignItems: "center", padding: 40 },
  emptyText: { color: colors.text, fontWeight: "700", fontSize: 15, marginTop: 12 },
  emptySub: { color: colors.textDim, fontSize: 12, marginTop: 4, textAlign: "center" },
  card: { backgroundColor: colors.surface, borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: colors.border },
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  jobId: { color: colors.textDim, fontFamily: "monospace", fontSize: 11 },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 100 },
  pillText: { fontSize: 9, fontWeight: "800", letterSpacing: 0.8 },
  custName: { color: colors.text, fontSize: 17, fontWeight: "800", marginTop: 6 },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 6, marginTop: 4 },
  rowText: { color: colors.textDim, fontSize: 12, flex: 1 },
  notes: { color: colors.textDim, fontStyle: "italic", fontSize: 12, marginTop: 8 },
  priceRow: { flexDirection: "row", justifyContent: "space-between", backgroundColor: colors.bg, padding: 10, borderRadius: 8, marginTop: 12, borderWidth: 1, borderColor: colors.borderSoft },
  priceLabel: { color: colors.textDim, fontSize: 9, fontWeight: "800", letterSpacing: 1 },
  priceValue: { color: colors.success, fontSize: 18, fontWeight: "900" },
  priceLabelR: { color: colors.textDim, fontSize: 9, fontWeight: "800", letterSpacing: 1, textAlign: "right" },
  priceValueR: { color: colors.textDim, fontSize: 14, fontWeight: "700", textAlign: "right" },
  actions: { flexDirection: "row", gap: 8, marginTop: 12 },
  btn: { flex: 1, paddingVertical: 11, borderRadius: 100, alignItems: "center", justifyContent: "center" },
  btnPrimary: { backgroundColor: colors.warning },
  btnPrimaryText: { color: "#fff", fontWeight: "800", fontSize: 13 },
  btnGhost: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, flex: 0.5 },
  btnGhostText: { color: colors.text, fontWeight: "800", fontSize: 13 },
});

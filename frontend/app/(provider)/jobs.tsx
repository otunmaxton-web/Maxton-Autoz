import { useEffect, useState, useCallback } from "react";
import { View, Text, FlatList, TouchableOpacity, StyleSheet, Switch, Alert, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, colors, formatPrice } from "@/src/api";
import { useAuth } from "@/src/context/AuthContext";

export default function ProviderJobs() {
  const { user, refresh } = useAuth();
  const [online, setOnline] = useState(user?.online || false);
  const [jobs, setJobs] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try { const r = await api.get("/provider/jobs"); setJobs(r.data.jobs); } catch {}
    setRefreshing(false);
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { setOnline(user?.online || false); }, [user]);

  const toggle = async (v: boolean) => {
    setOnline(v);
    await api.post("/provider/availability", { online: v });
    refresh();
  };

  const act = async (booking_id: string, action: "accept" | "decline" | "arrived" | "complete") => {
    try {
      await api.post("/provider/job-action", { booking_id, action });
      load();
    } catch (e: any) { Alert.alert("Error", e?.response?.data?.detail || "Failed"); }
  };

  return (
    <SafeAreaView style={styles.c} testID="provider-jobs">
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Hey, {user?.name?.split(" ")[0]}</Text>
          <Text style={styles.statusText}>{online ? "🟢 Available for jobs" : "⚫ Offline"}</Text>
        </View>
        <Switch testID="availability-toggle" value={online} onValueChange={toggle} trackColor={{ true: colors.success, false: colors.border }} thumbColor="#fff" />
      </View>
      <Text style={styles.section}>{online ? `${jobs.length} ACTIVE JOBS` : "GO ONLINE TO RECEIVE JOBS"}</Text>
      <FlatList
        data={jobs}
        keyExtractor={i => i.booking_id}
        contentContainerStyle={{ padding: 16, paddingTop: 0 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={colors.textDim} />}
        ListEmptyComponent={<Text style={{ color: colors.textDim, textAlign: "center", marginTop: 40 }}>No jobs nearby. Stay tuned!</Text>}
        renderItem={({ item }) => (
          <View style={styles.jobCard} testID={`job-${item.booking_id}`}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={styles.jobSvc}>{item.service_name}</Text>
              <Text style={styles.jobPrice}>{formatPrice(item.price)}</Text>
            </View>
            <Text style={styles.jobLoc}>📍 {item.location?.address || "Customer location"}</Text>
            <Text style={styles.jobMeta}>ETA {item.eta_min}m · {item.emergency ? "🆘 EMERGENCY" : "Scheduled"}</Text>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
              {item.status === "searching" && (
                <>
                  <TouchableOpacity style={[styles.btn, { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.emergency }]} onPress={() => act(item.booking_id, "decline")} testID={`decline-${item.booking_id}`}>
                    <Text style={{ color: colors.emergency, fontWeight: "800" }}>DECLINE</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.btn, { backgroundColor: colors.success }]} onPress={() => act(item.booking_id, "accept")} testID={`accept-${item.booking_id}`}>
                    <Text style={{ color: colors.text, fontWeight: "800" }}>ACCEPT</Text>
                  </TouchableOpacity>
                </>
              )}
              {item.status === "assigned" && (
                <TouchableOpacity style={[styles.btn, { backgroundColor: colors.primary }]} onPress={() => act(item.booking_id, "arrived")} testID={`arrive-${item.booking_id}`}>
                  <Text style={{ color: colors.text, fontWeight: "800" }}>I&apos;VE ARRIVED</Text>
                </TouchableOpacity>
              )}
              {item.status === "arrived" && (
                <TouchableOpacity style={[styles.btn, { backgroundColor: colors.warning }]} onPress={() => act(item.booking_id, "complete")} testID={`complete-${item.booking_id}`}>
                  <Text style={{ color: "#000", fontWeight: "800" }}>COMPLETE JOB</Text>
                </TouchableOpacity>
              )}
              {item.status === "completed" && <Text style={{ color: colors.success, fontWeight: "700" }}>✓ Completed</Text>}
            </View>
          </View>
        )}
      />
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 20 },
  greeting: { color: colors.text, fontSize: 24, fontWeight: "800" },
  statusText: { color: colors.textDim, fontSize: 13, marginTop: 4 },
  section: { color: colors.textDim, fontSize: 11, fontWeight: "700", letterSpacing: 1.5, paddingHorizontal: 20, marginBottom: 8 },
  jobCard: { backgroundColor: colors.surface, padding: 16, borderRadius: 16, marginBottom: 10, borderWidth: 1, borderColor: colors.border },
  jobSvc: { color: colors.text, fontSize: 17, fontWeight: "800" },
  jobPrice: { color: colors.warning, fontSize: 22, fontWeight: "900" },
  jobLoc: { color: colors.textDim, fontSize: 13, marginTop: 6 },
  jobMeta: { color: colors.textDim, fontSize: 12, marginTop: 4 },
  btn: { flex: 1, height: 44, borderRadius: 100, alignItems: "center", justifyContent: "center" },
});

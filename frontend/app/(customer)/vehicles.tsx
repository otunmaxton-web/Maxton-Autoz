import { useEffect, useState } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, FlatList, Alert, KeyboardAvoidingView, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { api, colors } from "@/src/api";

export default function Vehicles() {
  const router = useRouter();
  const [list, setList] = useState<any[]>([]);
  const [form, setForm] = useState({ make: "", model: "", year: "", color: "", plate: "" });

  const load = async () => { const r = await api.get("/vehicles"); setList(r.data.vehicles); };
  useEffect(() => { load(); }, []);

  const add = async () => {
    if (!form.make || !form.model || !form.year || !form.plate) return Alert.alert("Missing", "Fill required fields");
    try {
      await api.post("/vehicles", { ...form, year: parseInt(form.year, 10) });
      setForm({ make: "", model: "", year: "", color: "", plate: "" });
      load();
    } catch (e: any) {
      Alert.alert("Error", e?.response?.data?.detail || "Failed");
    }
  };
  const del = async (id: string) => { await api.delete(`/vehicles/${id}`); load(); };

  return (
    <SafeAreaView style={styles.c} testID="vehicles-screen">
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <View style={{ padding: 20 }}>
          <TouchableOpacity onPress={() => router.back()} testID="veh-back"><Text style={{ color: colors.primary }}>← Back</Text></TouchableOpacity>
          <Text style={styles.h1}>My Vehicles</Text>
        </View>
        <FlatList
          data={list}
          keyExtractor={i => i.vehicle_id}
          contentContainerStyle={{ paddingHorizontal: 20 }}
          ListEmptyComponent={<Text style={{ color: colors.textDim, textAlign: "center", marginVertical: 20 }}>No vehicles yet.</Text>}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{item.year} {item.make} {item.model}</Text>
                <Text style={styles.sub}>{item.plate} · {item.color}</Text>
              </View>
              <TouchableOpacity testID={`del-${item.vehicle_id}`} onPress={() => del(item.vehicle_id)}><Text style={{ color: colors.emergency }}>Delete</Text></TouchableOpacity>
            </View>
          )}
          ListFooterComponent={
            <View style={styles.formBox}>
              <Text style={styles.formTitle}>Add Vehicle</Text>
              {(["make", "model", "year", "color", "plate"] as const).map(f => (
                <TextInput
                  key={f}
                  testID={`form-${f}`}
                  placeholder={f.toUpperCase()}
                  placeholderTextColor={colors.textDim}
                  style={styles.input}
                  value={form[f]}
                  onChangeText={(t) => setForm(s => ({ ...s, [f]: t }))}
                  keyboardType={f === "year" ? "numeric" : "default"}
                />
              ))}
              <TouchableOpacity testID="add-vehicle-submit" style={styles.btn} onPress={add}>
                <Text style={styles.btnText}>ADD VEHICLE</Text>
              </TouchableOpacity>
            </View>
          }
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  h1: { color: "#fff", fontSize: 28, fontWeight: "800", marginTop: 16 },
  card: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, padding: 16, borderRadius: 12, marginBottom: 8, borderWidth: 1, borderColor: colors.border },
  title: { color: "#fff", fontWeight: "700" },
  sub: { color: colors.textDim, fontSize: 13, marginTop: 2 },
  formBox: { marginTop: 24, padding: 16, backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, marginBottom: 30 },
  formTitle: { color: "#fff", fontSize: 16, fontWeight: "800", marginBottom: 12 },
  input: { backgroundColor: colors.bg, color: "#fff", padding: 12, borderRadius: 10, marginBottom: 8, borderWidth: 1, borderColor: colors.border },
  btn: { backgroundColor: colors.primary, height: 48, borderRadius: 100, alignItems: "center", justifyContent: "center", marginTop: 8 },
  btnText: { color: "#fff", fontWeight: "800", letterSpacing: 1.2 },
});

import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@/src/context/AuthContext";
import { colors } from "@/src/api";

export default function Account() {
  const { user, signOut } = useAuth();
  const router = useRouter();
  return (
    <SafeAreaView style={styles.c} testID="account-screen">
      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <View style={styles.profile}>
          <View style={styles.avatar}><Text style={{ color: "#fff", fontSize: 32, fontWeight: "800" }}>{user?.name?.charAt(0) || "?"}</Text></View>
          <Text style={styles.name}>{user?.name}</Text>
          <Text style={styles.email}>{user?.email}</Text>
          <View style={styles.rolePill}><Text style={styles.roleText}>{user?.role?.toUpperCase()}</Text></View>
        </View>

        {[
          { id: "vehicles", label: "🚗 My Vehicles", path: "/(customer)/vehicles", show: true },
          { id: "history", label: "📋 Service History", path: "/(customer)/history", show: true },
          { id: "max", label: "💬 Chat with Max (24/7 Support)", path: "/max", show: true },
          { id: "diagnose", label: "🤖 AI Mechanic", path: "/(customer)/diagnose", show: true },
          { id: "share", label: "📲 Share App / QR Code", path: "/share", show: true },
          { id: "dashboard", label: "📊 Activity Dashboard", path: "/(customer)/history", show: true },
          { id: "admin", label: "👑 Admin Console", path: "/admin", show: user?.role === "admin" },
        ].filter(it => it.show).map(it => (
          <TouchableOpacity key={it.id} testID={`acct-${it.id}`} style={styles.row} onPress={() => router.push(it.path as any)}>
            <Text style={styles.rowText}>{it.label}</Text>
            <Text style={{ color: colors.textDim }}>›</Text>
          </TouchableOpacity>
        ))}

        <View style={styles.upsellBox}>
          <Text style={styles.upsellTitle}>⭐ Maxton Premium</Text>
          <Text style={styles.upsellSub}>Unlimited rescues, priority dispatch, 20% off all services.</Text>
          <Text style={styles.upsellPrice}>₦4,999/mo</Text>
          <TouchableOpacity testID="subscribe-cta" style={styles.upsellBtn}>
            <Text style={{ color: "#000", fontWeight: "900", letterSpacing: 1 }}>UPGRADE</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity testID="logout-btn" style={styles.logout} onPress={async () => { await signOut(); router.replace("/"); }}>
          <Text style={{ color: colors.emergency, fontWeight: "800" }}>SIGN OUT</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  profile: { alignItems: "center", marginBottom: 24 },
  avatar: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", marginBottom: 12 },
  name: { color: "#fff", fontSize: 22, fontWeight: "800" },
  email: { color: colors.textDim, fontSize: 14, marginTop: 4 },
  rolePill: { backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 100, borderWidth: 1, borderColor: colors.border, marginTop: 10 },
  roleText: { color: colors.primary, fontSize: 10, fontWeight: "800", letterSpacing: 1.5 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: colors.surface, padding: 16, borderRadius: 12, marginBottom: 8, borderWidth: 1, borderColor: colors.border },
  rowText: { color: "#fff", fontSize: 15, fontWeight: "600" },
  upsellBox: { marginTop: 24, padding: 20, borderRadius: 20, backgroundColor: colors.gold, alignItems: "flex-start" },
  upsellTitle: { color: "#000", fontSize: 18, fontWeight: "900" },
  upsellSub: { color: "#000", marginTop: 6, fontSize: 13, opacity: 0.8 },
  upsellPrice: { color: "#000", fontSize: 28, fontWeight: "900", marginTop: 8 },
  upsellBtn: { backgroundColor: "#fff", paddingHorizontal: 28, paddingVertical: 12, borderRadius: 100, marginTop: 12 },
  logout: { padding: 16, alignItems: "center", marginTop: 24, borderWidth: 1, borderColor: colors.emergency, borderRadius: 12 },
});

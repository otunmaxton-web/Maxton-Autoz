import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@/src/context/AuthContext";
import { colors } from "@/src/api";

export default function ProviderAccount() {
  const { user, signOut } = useAuth();
  const router = useRouter();
  const verifStatus = (user as any)?.verification_status || "not_started";
  const statusColor = verifStatus === "approved" ? colors.success : verifStatus === "rejected" ? colors.emergency : colors.warning;
  const statusLabel = verifStatus === "approved" ? "✓ VERIFIED" : verifStatus === "pending" ? "⏳ UNDER REVIEW" : verifStatus === "rejected" ? "✗ REJECTED" : "⚠ NOT STARTED";

  return (
    <SafeAreaView style={styles.c} testID="provider-account">
      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <View style={styles.profile}>
          <View style={styles.avatar}><Text style={{ color: "#000", fontSize: 32, fontWeight: "800" }}>{user?.name?.charAt(0)}</Text></View>
          <Text style={styles.name}>{user?.name}</Text>
          <Text style={styles.email}>{user?.email}</Text>
          <View style={[styles.proBadge, { backgroundColor: statusColor }]}>
            <Text style={{ color: "#000", fontSize: 10, fontWeight: "900", letterSpacing: 1.2 }}>{statusLabel}</Text>
          </View>
          <Text style={styles.rating}>⭐ {user?.rating?.toFixed(1) || "5.0"}</Text>
        </View>

        <TouchableOpacity testID="goto-verification" style={styles.row} onPress={() => router.push("/(provider)/verification")}>
          <Text style={styles.rowText}>📋 Verification & Documents</Text>
          <Text style={{ color: colors.textDim }}>›</Text>
        </TouchableOpacity>

        {user?.is_admin && (
          <TouchableOpacity testID="goto-admin-dashboard" style={styles.row} onPress={() => router.push("/admin")}>
            <Text style={styles.rowText}>📊 Activity Dashboard</Text>
            <Text style={{ color: colors.textDim }}>›</Text>
          </TouchableOpacity>
        )}

        <View style={styles.statBox}>
          <Text style={styles.statLabel}>SERVICE PRO STATUS</Text>
          <Text style={{ color: statusColor, fontSize: 16, fontWeight: "700", marginTop: 4 }}>
            {verifStatus === "approved" ? "● Documents verified · Ready to earn" : verifStatus === "pending" ? "● Documents under review" : "● Upload documents to start earning"}
          </Text>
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
  avatar: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.warning, alignItems: "center", justifyContent: "center", marginBottom: 12 },
  name: { color: colors.text, fontSize: 22, fontWeight: "800" },
  email: { color: colors.textDim, fontSize: 14, marginTop: 4 },
  proBadge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 100, marginTop: 10 },
  rating: { color: colors.text, fontSize: 22, fontWeight: "900", marginTop: 12 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: colors.surface, padding: 16, borderRadius: 12, marginBottom: 12, borderWidth: 1, borderColor: colors.border },
  rowText: { color: colors.text, fontSize: 15, fontWeight: "600" },
  statBox: { backgroundColor: colors.surface, padding: 18, borderRadius: 16, borderWidth: 1, borderColor: colors.border, marginBottom: 16 },
  statLabel: { color: colors.textDim, fontSize: 11, fontWeight: "700", letterSpacing: 1.5 },
  logout: { padding: 16, alignItems: "center", marginTop: 24, borderWidth: 1, borderColor: colors.emergency, borderRadius: 12 },
});

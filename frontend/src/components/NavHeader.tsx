import { TouchableOpacity, Text, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { colors } from "@/src/api";
import { useAuth } from "@/src/context/AuthContext";

/**
 * Reusable "Back" and "Home" header row.
 * Place at the top of any non-tab screen.
 */
export function NavHeader({ showBack = true }: { showBack?: boolean }) {
  const router = useRouter();
  const { user } = useAuth();
  const homePath = user?.role === "provider" ? "/(provider)/jobs" : "/(customer)/home";

  return (
    <View style={styles.row}>
      {showBack ? (
        <TouchableOpacity testID="nav-back" onPress={() => router.back()} style={styles.btn}>
          <Text style={styles.btnText}>← Back</Text>
        </TouchableOpacity>
      ) : <View />}
      <TouchableOpacity
        testID="nav-home"
        onPress={() => router.replace(homePath as any)}
        style={[styles.btn, styles.homeBtn]}
      >
        <Text style={styles.homeText}>🏠 Home</Text>
      </TouchableOpacity>
    </View>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 4, marginBottom: 8 },
  btn: { paddingVertical: 6, paddingHorizontal: 12 },
  btnText: { color: colors.primary, fontSize: 15, fontWeight: "600" },
  homeBtn: { backgroundColor: colors.surface, borderRadius: 100, borderWidth: 1, borderColor: colors.border },
  homeText: { color: "#fff", fontSize: 13, fontWeight: "700" },
});

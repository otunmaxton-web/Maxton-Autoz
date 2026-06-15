import { TouchableOpacity, Text, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { colors } from "@/src/api";
import { useAuth } from "@/src/context/AuthContext";

/**
 * Reusable header row.
 * - `showBack` (default true): renders a Back button on the left.
 * - `showHome` (default false): renders a Home button on the right.
 *   The Home button is intentionally OPT-IN — currently used only on the
 *   admin dashboard. Customer / provider screens rely on tab navigation
 *   and the Back button, so they don't need a duplicate Home control.
 */
export function NavHeader({
  showBack = true,
  showHome = false,
}: {
  showBack?: boolean;
  showHome?: boolean;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const homePath = user?.role === "provider" ? "/(provider)/jobs" : "/(customer)/home";

  // If nothing to render, render nothing (keeps layout clean).
  if (!showBack && !showHome) return null;

  return (
    <View style={styles.row}>
      {showBack ? (
        <TouchableOpacity testID="nav-back" onPress={() => router.back()} style={styles.btn}>
          <Text style={styles.btnText}>← Back</Text>
        </TouchableOpacity>
      ) : <View />}
      {showHome ? (
        <TouchableOpacity
          testID="nav-home"
          onPress={() => router.replace(homePath as any)}
          style={[styles.btn, styles.homeBtn]}
        >
          <Text style={styles.homeText}>🏠 Home</Text>
        </TouchableOpacity>
      ) : <View />}
    </View>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 4, marginBottom: 8 },
  btn: { paddingVertical: 6, paddingHorizontal: 12 },
  btnText: { color: colors.primary, fontSize: 15, fontWeight: "600" },
  homeBtn: { backgroundColor: colors.surface, borderRadius: 100, borderWidth: 1, borderColor: colors.border },
  homeText: { color: colors.text, fontSize: 13, fontWeight: "700" },
});

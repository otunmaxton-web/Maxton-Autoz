/**
 * Mobile AdminShell — port of /app/website-netlify/components/admin/AdminShell.tsx.
 *
 * Visual contract (must match the website 1:1):
 *   • Top bar: "User dashboard" back link, navy "ADMIN" shield pill + admin email,
 *     "Sign out" button.
 *   • Below the top bar: 4-tab segmented nav — Overview / Users / Bookings /
 *     Quotes (the only items in the website sidebar).
 *   • Page content scrolls below.
 *
 * Role gate: anyone whose role !== "admin" is bounced back to the customer
 * home (matches website's redirect to /dashboard).
 */
import React, { useEffect } from "react";
import {
  View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, useRouter, usePathname } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/src/context/AuthContext";

// EXACT website tokens (from /app/website-netlify/tailwind.config.js)
export const ADMIN_THEME = {
  navy: "#0A2540",
  navyDeep: "#061A30",
  navySoft: "#E6ECF3",
  ember: "#D03A2D",
  gold: "#E0B96A",
  ink50: "#F8F9FB",
  ink100: "#F1F4F8",
  ink200: "#E2E6EC",
  ink300: "#C8CFD8",
  ink400: "#9AA4B0",
  ink500: "#5C6B7A",
  ink700: "#2B3B4A",
  white: "#FFFFFF",
  rose50: "#FFF1F2",
  rose200: "#FECDD3",
  rose600: "#E11D48",
  rose700: "#BE123C",
  emerald50: "#ECFDF5",
  emerald200: "#A7F3D0",
  emerald500: "#10B981",
  emerald700: "#047857",
  amber100: "#FEF3C7",
  amber800: "#92400E",
  sky100: "#E0F2FE",
  sky800: "#075985",
} as const;

const NAV_LINKS: { path: string; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { path: "/admin-console", label: "Overview", icon: "grid-outline" },
  { path: "/admin-console/users", label: "Users", icon: "people-outline" },
  { path: "/admin-console/bookings", label: "Bookings", icon: "calendar-outline" },
  { path: "/admin-console/quotes", label: "Quotes", icon: "clipboard-outline" },
];

type Props = {
  children: React.ReactNode;
  /** Page-level scroll component is owned by the child unless `scrollable=true` */
  scrollable?: boolean;
  /** Optional refresh control passed through to the internal ScrollView. */
  refreshControl?: React.ReactElement<any>;
};

export default function AdminShell({ children, scrollable = true, refreshControl }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, logout } = useAuth();

  useEffect(() => {
    if (!user) {
      router.replace("/(auth)/login");
      return;
    }
    const role = String(user.role || "").toLowerCase();
    if (role !== "admin" && role !== "super_admin") {
      router.replace("/(customer)/home");
    }
  }, [user, router]);

  if (!user || (String(user.role || "").toLowerCase() !== "admin" && String(user.role || "").toLowerCase() !== "super_admin")) {
    return (
      <View style={{ flex: 1, backgroundColor: ADMIN_THEME.ink50, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator color={ADMIN_THEME.navy} />
        <Text style={{ marginTop: 12, color: ADMIN_THEME.ink500, fontSize: 12, fontWeight: "600" }}>
          Verifying admin access…
        </Text>
      </View>
    );
  }

  const signOut = async () => {
    try { await logout?.(); } catch {}
    router.replace("/(auth)/login");
  };

  return (
    <View style={{ flex: 1, backgroundColor: ADMIN_THEME.ink50 }} testID="admin-shell">
      <Stack.Screen options={{ headerShown: false }} />

      {/* Top bar */}
      <SafeAreaView edges={["top"]} style={styles.topBar}>
        <TouchableOpacity
          testID="admin-back-to-dashboard"
          onPress={() => router.replace("/(customer)/home")}
          style={styles.backLink}
          hitSlop={10}
        >
          <Ionicons name="chevron-back" size={12} color={ADMIN_THEME.ink500} />
          <Text style={styles.backText}>User dashboard</Text>
        </TouchableOpacity>

        <View style={styles.userRow}>
          <View style={styles.adminPill}>
            <Ionicons name="shield-checkmark" size={11} color="#fff" />
            <Text style={styles.adminPillText}>ADMIN</Text>
          </View>
          <Text style={styles.adminEmail} numberOfLines={1}>{user.email}</Text>
          <TouchableOpacity onPress={signOut} testID="admin-sign-out" style={styles.signOutBtn}>
            <Ionicons name="log-out-outline" size={14} color={ADMIN_THEME.navy} />
            <Text style={styles.signOutText}>Sign out</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      {/* Tabs */}
      <View style={styles.tabsWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
          {NAV_LINKS.map((link) => {
            const active = pathname === link.path || (link.path !== "/admin-console" && pathname?.startsWith(link.path));
            return (
              <TouchableOpacity
                key={link.path}
                onPress={() => router.replace(link.path as any)}
                style={[styles.tab, active && styles.tabActive]}
                testID={`admin-tab-${link.label.toLowerCase()}`}
              >
                <Ionicons name={link.icon} size={14} color={active ? "#fff" : ADMIN_THEME.navy} />
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{link.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Body */}
      {scrollable ? (
        <ScrollView
          contentContainerStyle={styles.body}
          refreshControl={refreshControl}
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>{children}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    backgroundColor: ADMIN_THEME.white,
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: ADMIN_THEME.ink200,
  },
  backLink: { flexDirection: "row", alignItems: "center", gap: 2, paddingTop: 4 },
  backText: { color: ADMIN_THEME.ink500, fontSize: 11, fontWeight: "800" },

  userRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
  adminPill: {
    flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10,
    paddingVertical: 4, borderRadius: 100, backgroundColor: ADMIN_THEME.navy,
  },
  adminPillText: { color: "#fff", fontSize: 10, fontWeight: "900", letterSpacing: 1.4 },
  adminEmail: { flex: 1, color: ADMIN_THEME.ink500, fontSize: 11, fontWeight: "700" },
  signOutBtn: {
    flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12,
    paddingVertical: 6, borderRadius: 100, borderWidth: 1, borderColor: ADMIN_THEME.ink200,
    backgroundColor: ADMIN_THEME.white,
  },
  signOutText: { color: ADMIN_THEME.navy, fontSize: 11, fontWeight: "900" },

  tabsWrap: {
    backgroundColor: ADMIN_THEME.white,
    borderBottomWidth: 1,
    borderBottomColor: ADMIN_THEME.ink200,
    paddingVertical: 8,
  },
  tabsRow: { gap: 6, paddingHorizontal: 12 },
  tab: {
    flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14,
    paddingVertical: 8, borderRadius: 12,
  },
  tabActive: { backgroundColor: ADMIN_THEME.navy },
  tabText: { color: ADMIN_THEME.navy, fontSize: 13, fontWeight: "800" },
  tabTextActive: { color: "#fff" },

  body: { padding: 16, paddingBottom: 40, gap: 0 },
});

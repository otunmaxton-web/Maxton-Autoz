/**
 * Mobile AdminShell — port of /app/website-netlify/components/admin/AdminShell.tsx
 * with an added hamburger drawer that exposes the full 20-item admin nav
 * (mirrors the website's left sidebar).
 *
 * Visual contract (must match the website 1:1):
 *   • Top bar: hamburger button → drawer; "ADMIN" shield pill + admin email;
 *     "Sign out" button.
 *   • Below: 4-tab segmented quick-nav (Overview / Users / Bookings / Quotes)
 *     for the screens that exist today.
 *   • Drawer: full 20-item admin nav — every item routes to either an existing
 *     screen or a "Coming soon" placeholder modal that lists what's pending.
 *   • Page content scrolls below.
 *
 * Role gate: anyone whose role !== "admin" is bounced back to the customer
 * home (matches website's redirect to /dashboard).
 */
import React, { useEffect, useState } from "react";
import {
  View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator,
  Modal, Pressable, Linking, Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, useRouter, usePathname } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/src/context/AuthContext";
import { colors as themeColors } from "@/src/api";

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

/** Full sidebar — mirrors the website's left-rail admin nav. Items that
 *  don't yet have a dedicated mobile screen open the "Coming soon" sheet. */
type DrawerItem = {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  path?: string;             // dedicated screen exists
  section?: string;          // section group label
  external?: string;         // tel: / mailto: link
};
const DRAWER_GROUPS: { title: string; items: DrawerItem[] }[] = [
  {
    title: "OVERVIEW",
    items: [
      { label: "Dashboard",   icon: "grid-outline",     path: "/admin-console" },
      { label: "Analytics",   icon: "bar-chart-outline", path: "/admin-console/analytics" },
      { label: "Reports",     icon: "document-text-outline", path: "/admin-console/analytics" },
      { label: "Notifications", icon: "notifications-outline", path: "/admin-console/notifications" },
      { label: "Audit Logs",  icon: "receipt-outline",   path: "/admin-console/audit-logs" },
    ],
  },
  {
    title: "PEOPLE",
    items: [
      { label: "Users",       icon: "people-outline",   path: "/admin-console/users" },
      { label: "Customers",   icon: "person-outline",   path: "/admin-console/users" },
      { label: "Providers",   icon: "construct-outline", path: "/admin-console/providers" },
      { label: "Admins",      icon: "shield-checkmark-outline", path: "/admin-console/users" },
    ],
  },
  {
    title: "OPERATIONS",
    items: [
      { label: "Bookings",    icon: "calendar-outline", path: "/admin-console/bookings" },
      { label: "Quotes",      icon: "clipboard-outline", path: "/admin-console/quotes" },
      { label: "Vehicles",    icon: "car-outline" },
    ],
  },
  {
    title: "CATALOG",
    items: [
      { label: "Services",            icon: "pricetag-outline", path: "/admin-console/services" },
      { label: "Service Categories",  icon: "albums-outline",   path: "/admin-console/services" },
      { label: "Service Subcategories", icon: "list-outline",   path: "/admin-console/services" },
    ],
  },
  {
    title: "BILLING",
    items: [
      { label: "Payments",      icon: "card-outline" },
      { label: "Transactions",  icon: "swap-horizontal-outline" },
      { label: "Subscriptions", icon: "ribbon-outline" },
    ],
  },
  {
    title: "ACCOUNT",
    items: [
      { label: "Settings", icon: "settings-outline" },
      { label: "Profile",  icon: "person-circle-outline", path: "/(customer)/account" },
    ],
  },
];

type Props = {
  children: React.ReactNode;
  scrollable?: boolean;
  refreshControl?: React.ReactElement<any>;
};

export default function AdminShell({ children, scrollable = true, refreshControl }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading, logout } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [comingSoonLabel, setComingSoonLabel] = useState<string | null>(null);

  useEffect(() => {
    // Wait for AuthContext.bootstrap() to finish before making a routing
    // decision — otherwise refreshing /admin-console briefly flashes the
    // login screen even for logged-in admins.
    if (loading) return;
    if (!user) {
      router.replace("/(auth)/login");
      return;
    }
    const role = String(user.role || "").toLowerCase();
    if (role !== "admin" && role !== "super_admin") {
      router.replace("/(customer)/home");
    }
  }, [user, loading, router]);

  if (
    loading ||
    !user ||
    (String(user.role || "").toLowerCase() !== "admin" &&
      String(user.role || "").toLowerCase() !== "super_admin")
  ) {
    return (
      <View style={{ flex: 1, backgroundColor: themeColors.bg, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator color={themeColors.primary} />
        <Text style={{ marginTop: 12, color: themeColors.textDim, fontSize: 12, fontWeight: "600" }}>
          Verifying admin access…
        </Text>
      </View>
    );
  }

  const signOut = async () => {
    try { await logout?.(); } catch {}
    setDrawerOpen(false);
    router.replace("/(auth)/login");
  };

  const onDrawerItem = (item: DrawerItem) => {
    setDrawerOpen(false);
    if (item.external) {
      Linking.openURL(item.external).catch(() => {});
      return;
    }
    if (item.path) {
      router.push(item.path as any);
      return;
    }
    // No dedicated screen yet → show coming-soon explainer.
    setComingSoonLabel(item.label);
  };

  return (
    <View style={{ flex: 1, backgroundColor: themeColors.bg }} testID="admin-shell">
      <Stack.Screen options={{ headerShown: false }} />

      {/* Top bar */}
      <SafeAreaView edges={["top"]} style={styles.topBar}>
        <View style={styles.userRow}>
          <TouchableOpacity
            onPress={() => setDrawerOpen(true)}
            style={styles.hamburger}
            testID="admin-hamburger"
            accessibilityLabel="Open admin menu"
            activeOpacity={0.7}
          >
            <Ionicons name="menu" size={20} color={ADMIN_THEME.navy} />
          </TouchableOpacity>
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

      {/* Quick-nav tabs */}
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

      {/* Drawer overlay */}
      <Modal
        visible={drawerOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setDrawerOpen(false)}
      >
        <Pressable style={styles.drawerBackdrop} onPress={() => setDrawerOpen(false)} />
        <View style={styles.drawerPanel}>
          <SafeAreaView edges={["top"]} style={styles.drawerHeader}>
            <View style={styles.drawerHeaderRow}>
              <View style={styles.drawerLogo}>
                <Ionicons name="shield-checkmark" size={20} color={ADMIN_THEME.white} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.drawerBrand}>MAXTON AUTOZ</Text>
                <Text style={styles.drawerSub}>Admin Console</Text>
              </View>
              <TouchableOpacity
                onPress={() => setDrawerOpen(false)}
                testID="admin-drawer-close"
                style={styles.drawerClose}
                activeOpacity={0.7}
              >
                <Ionicons name="close" size={20} color={ADMIN_THEME.navy} />
              </TouchableOpacity>
            </View>
            <View style={styles.drawerUserChip}>
              <Text style={styles.drawerUserName} numberOfLines={1}>{user.name || "Administrator"}</Text>
              <Text style={styles.drawerUserEmail} numberOfLines={1}>{user.email}</Text>
            </View>
          </SafeAreaView>

          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 32 }}>
            {DRAWER_GROUPS.map((group) => (
              <View key={group.title} style={styles.drawerGroup}>
                <Text style={styles.drawerGroupTitle}>{group.title}</Text>
                {group.items.map((item) => {
                  const isActive = item.path && (pathname === item.path);
                  return (
                    <TouchableOpacity
                      key={item.label}
                      onPress={() => onDrawerItem(item)}
                      style={[styles.drawerItem, isActive && styles.drawerItemActive]}
                      testID={`admin-drawer-${item.label.toLowerCase().replace(/\s+/g, "-")}`}
                      activeOpacity={0.7}
                    >
                      <Ionicons
                        name={item.icon}
                        size={17}
                        color={isActive ? ADMIN_THEME.white : ADMIN_THEME.navy}
                      />
                      <Text style={[styles.drawerItemText, isActive && styles.drawerItemTextActive]}>
                        {item.label}
                      </Text>
                      {!item.path && !item.external ? (
                        <Text style={styles.drawerSoonPill}>SOON</Text>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            ))}
            {/* Logout at the bottom */}
            <View style={[styles.drawerGroup, { marginTop: 8 }]}>
              <TouchableOpacity
                onPress={signOut}
                style={[styles.drawerItem, { backgroundColor: ADMIN_THEME.rose50 }]}
                activeOpacity={0.7}
                testID="admin-drawer-logout"
              >
                <Ionicons name="log-out-outline" size={17} color={ADMIN_THEME.rose700} />
                <Text style={[styles.drawerItemText, { color: ADMIN_THEME.rose700, fontWeight: "900" }]}>
                  Logout
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Coming-soon explainer (when a drawer item has no screen yet) */}
      <Modal
        visible={!!comingSoonLabel}
        animationType="fade"
        transparent
        onRequestClose={() => setComingSoonLabel(null)}
      >
        <Pressable style={styles.soonBackdrop} onPress={() => setComingSoonLabel(null)}>
          <View style={styles.soonCard}>
            <View style={styles.soonIcon}>
              <Ionicons name="hammer-outline" size={22} color={ADMIN_THEME.navy} />
            </View>
            <Text style={styles.soonTitle}>{comingSoonLabel}</Text>
            <Text style={styles.soonBody}>
              This admin module is under active development. Visit the website
              admin dashboard to manage this section in the meantime.
            </Text>
            <TouchableOpacity
              onPress={() => setComingSoonLabel(null)}
              style={styles.soonBtn}
              activeOpacity={0.85}
            >
              <Text style={styles.soonBtnText}>Got it</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>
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
  userRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
  hamburger: {
    width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderColor: ADMIN_THEME.ink200, backgroundColor: ADMIN_THEME.white,
  },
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
    borderBottomWidth: 1, borderBottomColor: ADMIN_THEME.ink200,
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

  /* ─── Drawer ────────────────────────────────────────────────────────── */
  drawerBackdrop: { position: "absolute", inset: 0, backgroundColor: "rgba(10,37,64,0.55)" },
  drawerPanel: {
    position: "absolute", top: 0, bottom: 0, left: 0, width: "82%", maxWidth: 340,
    backgroundColor: ADMIN_THEME.white,
    ...Platform.select({
      ios: { shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 2, height: 0 } },
      android: { elevation: 14 },
      default: {},
    }),
  },
  drawerHeader: {
    backgroundColor: ADMIN_THEME.navy, paddingHorizontal: 16, paddingBottom: 18,
    borderBottomLeftRadius: 0,
  },
  drawerHeaderRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 4 },
  drawerLogo: {
    width: 38, height: 38, borderRadius: 10, alignItems: "center", justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.14)",
  },
  drawerBrand: { color: ADMIN_THEME.white, fontSize: 14, fontWeight: "900", letterSpacing: 1.6 },
  drawerSub: { color: "rgba(255,255,255,0.7)", fontSize: 10, fontWeight: "700", marginTop: 1, letterSpacing: 0.8 },
  drawerClose: {
    width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center",
    backgroundColor: ADMIN_THEME.white,
  },
  drawerUserChip: {
    marginTop: 14, paddingHorizontal: 12, paddingVertical: 10,
    backgroundColor: "rgba(255,255,255,0.10)", borderRadius: 12,
  },
  drawerUserName: { color: ADMIN_THEME.white, fontSize: 14, fontWeight: "900" },
  drawerUserEmail: { color: "rgba(255,255,255,0.7)", fontSize: 11, marginTop: 2 },

  drawerGroup: { paddingHorizontal: 12, paddingTop: 16, paddingBottom: 4 },
  drawerGroupTitle: { color: ADMIN_THEME.ink500, fontSize: 10, fontWeight: "900", letterSpacing: 1.6, paddingHorizontal: 8, marginBottom: 6 },
  drawerItem: {
    flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12,
    paddingVertical: 11, borderRadius: 10, marginBottom: 2,
  },
  drawerItemActive: { backgroundColor: ADMIN_THEME.navy },
  drawerItemText: { flex: 1, color: ADMIN_THEME.navy, fontSize: 13.5, fontWeight: "700" },
  drawerItemTextActive: { color: ADMIN_THEME.white, fontWeight: "900" },
  drawerSoonPill: {
    color: ADMIN_THEME.ink500, fontSize: 8.5, fontWeight: "900", letterSpacing: 1.2,
    paddingHorizontal: 7, paddingVertical: 3, borderRadius: 100,
    backgroundColor: ADMIN_THEME.ink100, overflow: "hidden",
  },

  /* ─── Coming-soon explainer ──────────────────────────────────────────── */
  soonBackdrop: {
    flex: 1, backgroundColor: "rgba(6,26,48,0.55)",
    alignItems: "center", justifyContent: "center", padding: 24,
  },
  soonCard: {
    width: "100%", maxWidth: 360, backgroundColor: ADMIN_THEME.white,
    borderRadius: 18, padding: 22, gap: 10,
  },
  soonIcon: {
    width: 44, height: 44, borderRadius: 12, backgroundColor: ADMIN_THEME.ink100,
    alignItems: "center", justifyContent: "center",
  },
  soonTitle: { color: ADMIN_THEME.navy, fontSize: 17, fontWeight: "900" },
  soonBody: { color: ADMIN_THEME.ink500, fontSize: 12.5, lineHeight: 18 },
  soonBtn: {
    marginTop: 8, paddingVertical: 12, borderRadius: 12,
    backgroundColor: ADMIN_THEME.navy, alignItems: "center",
  },
  soonBtnText: { color: ADMIN_THEME.white, fontSize: 13, fontWeight: "900", letterSpacing: 0.4 },

  backLink: { flexDirection: "row", alignItems: "center", gap: 2, paddingTop: 4 },
  backText: { color: ADMIN_THEME.ink500, fontSize: 11, fontWeight: "800" },
});

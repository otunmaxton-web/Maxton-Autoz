import { useEffect, useState, useCallback, useMemo } from "react";
import { View, Text, ScrollView, StyleSheet, RefreshControl, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { api, colors } from "@/src/api";
import { Bookings as WebBookings } from "@/src/services/website";

/**
 * Customer Notifications / Inbox screen.
 *
 * Bottom-nav entry. For now it's driven from the booking list (live status
 * changes from the FastAPI rescue flow). Once the push-notification feature
 * lands, the same screen will surface those entries too via a shared schema.
 *
 * Empty state is friendly and tells the customer when to expect entries here.
 */
type Booking = {
  booking_id: string;
  service_id: string;
  service_name?: string;
  status: string;
  provider_name?: string;
  created_at?: string;
  price?: number;
};

type Notification = {
  id: string;
  icon: keyof typeof import("@expo/vector-icons").Ionicons.glyphMap;
  tone: string;
  title: string;
  body: string;
  time: string;
  onPress?: () => void;
};

function relTime(iso?: string): string {
  if (!iso) return "";
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export default function Notifications() {
  const router = useRouter();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      // Session B.2b — Netlify Postgres is now the primary source. FastAPI is
      // read as best-effort fallback for legacy rescue bookings still in Mongo.
      const [netList, fastList] = await Promise.all([
        WebBookings.mine().catch(() => []),
        api.get("/bookings").then((r) => (r.data?.bookings || []) as any[]).catch(() => []),
      ]);
      const normalized: Booking[] = [
        ...fastList,
        ...netList.map((b: any) => ({
          booking_id: b.id,
          service_name: b.service || "Service",
          service_id: undefined,
          status: b.status || "pending",
          created_at: b.created_at,
        })),
      ];
      setBookings(normalized);
    } catch {}
    setLoading(false);
    setRefreshing(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const items: Notification[] = useMemo(() => {
    return bookings.slice(0, 30).map((b): Notification => {
      const status = b.status.toLowerCase();
      let icon: Notification["icon"] = "notifications-outline";
      let tone = colors.primary;
      let title = b.service_name || b.service_id;
      let body = `Status: ${status.replace(/_/g, " ")}`;

      if (status === "completed") {
        icon = "checkmark-done-circle";
        tone = colors.success;
        title = `${title} completed`;
        body = b.provider_name ? `by ${b.provider_name}. Tap to leave a review.` : "Tap to leave a review.";
      } else if (status === "cancelled") {
        icon = "close-circle";
        tone = colors.textMuted;
        title = `${title} cancelled`;
        body = "No charge applied. You can book again any time.";
      } else if (status === "in_progress" || status === "en_route" || status === "assigned") {
        icon = "navigate-circle";
        tone = colors.primary;
        title = `${title} in progress`;
        body = b.provider_name ? `${b.provider_name} is on the way.` : "We're matching a provider.";
      } else if (status === "pending") {
        icon = "time";
        tone = colors.warning || colors.primary;
        title = `${title} requested`;
        body = "We're finding the closest available pro.";
      }

      return {
        id: b.booking_id,
        icon,
        tone,
        title,
        body,
        time: relTime(b.created_at),
        onPress: () => { /* Tracking removed; notifications are display-only now. */ },
      };
    });
  }, [bookings, router]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID="customer-notifications">
      <SafeAreaView edges={["top"]} style={styles.header}>
        <Text style={styles.title}>Inbox</Text>
        <Text style={styles.sub}>Booking updates and announcements</Text>
      </SafeAreaView>

      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); load(); }}
            tintColor={colors.textDim}
          />
        }
      >
        {loading ? (
          <View style={{ paddingTop: 40, alignItems: "center" }}>
            <Text style={{ color: colors.textDim, fontSize: 13 }}>Loading…</Text>
          </View>
        ) : items.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="notifications-off-outline" size={48} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>Nothing yet</Text>
            <Text style={styles.emptySub}>
              Booking updates, dispatch confirmations and announcements will appear here.
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {items.map((n, i) => (
              <TouchableOpacity
                key={n.id}
                testID={`notif-${n.id}`}
                onPress={n.onPress}
                activeOpacity={0.7}
                style={[styles.item, i !== items.length - 1 && styles.divider]}
              >
                <View style={[styles.iconWrap, { backgroundColor: `${n.tone}1A` }]}>
                  <Ionicons name={n.icon} size={20} color={n.tone} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle} numberOfLines={1}>{n.title}</Text>
                  <Text style={styles.itemBody} numberOfLines={2}>{n.body}</Text>
                </View>
                <Text style={styles.itemTime}>{n.time}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16, backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  title: { color: colors.text, fontSize: 26, fontWeight: "900", letterSpacing: -0.6 },
  sub: { color: colors.textDim, fontSize: 13, marginTop: 2 },

  empty: { paddingVertical: 60, alignItems: "center", gap: 8 },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: "800", marginTop: 6 },
  emptySub: { color: colors.textDim, fontSize: 13, textAlign: "center", lineHeight: 19, paddingHorizontal: 40 },

  list: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.borderSoft, overflow: "hidden" },
  item: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  iconWrap: { width: 38, height: 38, borderRadius: 100, justifyContent: "center", alignItems: "center" },
  itemTitle: { color: colors.text, fontSize: 14, fontWeight: "800" },
  itemBody: { color: colors.textDim, fontSize: 12, marginTop: 2, lineHeight: 17 },
  itemTime: { color: colors.textMuted, fontSize: 11, fontWeight: "700", marginLeft: 8 },
});

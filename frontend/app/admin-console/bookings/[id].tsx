/**
 * Admin — Full Dispatch Flow for a single booking (mobile port).
 *
 * Matches /app/website-netlify/app/admin/bookings/[id]/page.tsx 1:1:
 *   1. Step timeline (Requested → Offered → Accepted → En route → Started → Completed)
 *   2. WebView with Leaflet + OSM tiles for pickup + assigned-pro pins
 *   3. Customer + vehicle + booking fields panel
 *   4. Assigned pro card (name, phone, rating, live status)
 *   5. Full offer history (every mechanic who received this dispatch)
 *
 * Polls /api/admin/bookings/:id/flow every 10s. No paid map keys needed.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, ScrollView,
  RefreshControl, Linking, Platform,
} from "react-native";
import { WebView } from "react-native-webview";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import AdminShell, { ADMIN_THEME as T } from "@/src/components/AdminShell";
import { websiteApi } from "@/src/services/website";

type TimelineEvent = {
  key: string; label: string; at: string | null;
  done: boolean; actor?: string; meta?: string;
};
type BookingFlow = {
  ok: boolean;
  booking: {
    id: string; _id: string; status: string; service: string;
    customer: { name: string; email: string; phone: string; user_id: string | null };
    vehicle: { make: string; model: string; year: string; display: string };
    pickup: { lat: number | null; lng: number | null; address: string; location_text: string };
    notes: string; preferred_date: string; preferred_time: string;
    created_at: string | null; updated_at: string | null;
    booking_fields: Record<string, string>;
    source: string;
  };
  assigned_pro: null | {
    mechanic_id: number; name: string; email: string; phone: string;
    rating: number | null; online: boolean; status: string;
    lat: number | null; lng: number | null; last_seen_at: string | null;
    current_job_status: string; current_job_id: number;
  };
  dispatch: { distance_km: number | null; eta_min: number | null; total_offers: number };
  timeline: TimelineEvent[];
  offer_history: Array<{
    job_id: number; mechanic_id: number; mechanic_name: string; status: string;
    offered_at: string | null; accepted_at: string | null; started_at: string | null;
    completed_at: string | null; cancelled_at: string | null; cancel_reason: string | null;
  }>;
  server_time: string;
};

const STATUS_COLOR: Record<string, { bg: string; fg: string }> = {
  pending:     { bg: T.amber100,  fg: T.amber800 },
  confirmed:   { bg: T.emerald50, fg: T.emerald700 },
  in_progress: { bg: T.sky100,    fg: T.sky800 },
  completed:   { bg: T.ink100,    fg: T.ink700 },
  cancelled:   { bg: T.rose50,    fg: T.rose700 },
  offered:     { bg: T.amber100,  fg: T.amber800 },
  accepted:    { bg: T.emerald50, fg: T.emerald700 },
  en_route:    { bg: T.sky100,    fg: T.sky800 },
  started:     { bg: T.sky100,    fg: T.sky800 },
  declined:    { bg: T.rose50,    fg: T.rose700 },
};

function fmtTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleString("en-NG", { hour12: false, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}
function relTime(iso: string | null): string {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.round(diff / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

// Inline HTML for the map — served to WebView. Uses Leaflet + free OSM tiles.
function buildMapHtml(pickup: { lat: number; lng: number }, pro: { lat: number; lng: number } | null): string {
  const points = pro ? [pickup, pro] : [pickup];
  const bounds = points.map((p) => `[${p.lat}, ${p.lng}]`).join(", ");
  return `<!DOCTYPE html>
<html><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0"/>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin=""/>
<style>html,body,#map{margin:0;padding:0;width:100%;height:100%;background:#F8F9FB}</style>
</head><body>
<div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin=""></script>
<script>
  var map = L.map('map', { zoomControl: false }).setView([${pickup.lat}, ${pickup.lng}], 14);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap'
  }).addTo(map);
  var pickupIcon = L.divIcon({
    html: '<div style="background:#D03A2D;color:#fff;width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:11px;box-shadow:0 2px 6px rgba(0,0,0,0.3);border:2px solid #fff">C</div>',
    className: '', iconSize: [26,26], iconAnchor: [13,13]
  });
  L.marker([${pickup.lat}, ${pickup.lng}], { icon: pickupIcon }).addTo(map).bindPopup('Customer pickup');
  ${pro ? `var proIcon = L.divIcon({
    html: '<div style="background:#047857;color:#fff;width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:11px;box-shadow:0 2px 6px rgba(0,0,0,0.3);border:2px solid #fff">P</div>',
    className: '', iconSize: [26,26], iconAnchor: [13,13]
  });
  L.marker([${pro.lat}, ${pro.lng}], { icon: proIcon }).addTo(map).bindPopup('Assigned pro');
  var line = L.polyline([[${pickup.lat}, ${pickup.lng}], [${pro.lat}, ${pro.lng}]], { color: '#0A2540', weight: 3, dashArray: '6,6', opacity: 0.7 }).addTo(map);` : ''}
  var bounds = L.latLngBounds([${bounds}]);
  if (bounds.isValid()) { map.fitBounds(bounds, { padding: [28, 28], maxZoom: 15 }); }
</script>
</body></html>`;
}

export default function AdminBookingFlow() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [data, setData] = useState<BookingFlow | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState("");
  const [live, setLive] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setErr("");
    try {
      const r = await websiteApi.get(`/admin/bookings/${id}/flow`);
      if (r.data?.ok) {
        setData(r.data);
        setLastUpdated(new Date());
      } else {
        setErr(r.data?.error || "failed_to_load");
      }
    } catch (e: any) {
      setErr(e?.response?.status === 403 ? "Admin access only." : (e?.response?.data?.error || "Network error."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => load(), 10_000);
    return () => clearInterval(t);
  }, [live, load]);

  const mapHtml = useMemo(() => {
    if (!data) return null;
    const pLat = data.booking.pickup.lat;
    const pLng = data.booking.pickup.lng;
    if (pLat === null || pLng === null) return null;
    const pro = data.assigned_pro;
    const proPoint = pro?.lat !== null && pro?.lat !== undefined && pro?.lng !== null && pro?.lng !== undefined
      ? { lat: pro!.lat as number, lng: pro!.lng as number }
      : null;
    return buildMapHtml({ lat: pLat, lng: pLng }, proPoint);
  }, [data]);

  if (loading && !data) {
    return (
      <AdminShell>
        <View style={{ padding: 40, alignItems: "center" }}>
          <ActivityIndicator color={T.navy} />
          <Text style={{ marginTop: 12, color: T.ink500, fontSize: 12 }}>Loading dispatch flow…</Text>
        </View>
      </AdminShell>
    );
  }

  if (err && !data) {
    return (
      <AdminShell>
        <View style={s.errBox}>
          <Ionicons name="alert-circle" size={16} color={T.rose700} />
          <View style={{ flex: 1 }}>
            <Text style={s.errTitle}>Could not load booking</Text>
            <Text style={s.errBody}>{err}</Text>
            <TouchableOpacity onPress={() => router.replace("/admin-console/bookings")} style={{ marginTop: 8 }}>
              <Text style={s.errLink}>← Back to bookings</Text>
            </TouchableOpacity>
          </View>
        </View>
      </AdminShell>
    );
  }
  if (!data) return null;

  const b = data.booking;
  const pro = data.assigned_pro;
  const sty = STATUS_COLOR[b.status] || { bg: T.ink100, fg: T.ink700 };

  return (
    <AdminShell
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={T.navy} />}
    >
      {/* Header row */}
      <View style={s.headerRow}>
        <TouchableOpacity onPress={() => router.replace("/admin-console/bookings")} style={s.backBtn}>
          <Ionicons name="chevron-back" size={14} color={T.navy} />
          <Text style={s.backBtnText}>Bookings</Text>
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={s.h1}>Dispatch flow.</Text>
          <Text style={s.sub}>#{b.id} · {relTime(b.created_at)}</Text>
        </View>
      </View>

      {/* Live pill */}
      <View style={s.liveRow}>
        <TouchableOpacity
          onPress={() => setLive((v) => !v)}
          style={[s.livePill, live ? s.livePillOn : s.livePillOff]}
        >
          <View style={[s.liveDot, { backgroundColor: live ? T.emerald500 : T.ink400 }]} />
          <Text style={[s.liveText, { color: live ? T.emerald700 : T.ink500 }]}>{live ? "LIVE" : "PAUSED"}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => load()} style={s.refreshBtn}>
          <Ionicons name="refresh" size={12} color={T.navy} />
          <Text style={s.refreshText}>Refresh</Text>
        </TouchableOpacity>
        {lastUpdated ? <Text style={s.lastUpdText}>{relTime(lastUpdated.toISOString())} · 10s poll</Text> : null}
      </View>

      {/* Status chip row */}
      <View style={s.statusRow}>
        <View style={[s.statusPill, { backgroundColor: sty.bg }]}>
          <Text style={[s.statusPillText, { color: sty.fg }]}>{b.status.replace("_", " ").toUpperCase()}</Text>
        </View>
        <View style={s.iconMeta}>
          <Ionicons name="cube-outline" size={11} color={T.ink500} />
          <Text style={s.iconMetaText}>{b.service}</Text>
        </View>
        {b.vehicle.display ? (
          <View style={s.iconMeta}>
            <Ionicons name="car-outline" size={11} color={T.ink500} />
            <Text style={s.iconMetaText}>{b.vehicle.display}</Text>
          </View>
        ) : null}
      </View>

      {/* Map card */}
      <View style={s.card}>
        <View style={s.cardHead}>
          <View style={s.cardHeadTitle}>
            <Ionicons name="location-outline" size={14} color={T.navy} />
            <Text style={s.cardHeadText}>Live location</Text>
          </View>
          {data.dispatch.distance_km !== null && (
            <Text style={s.distText}>
              <Text style={{ fontWeight: "900", color: T.navy }}>{data.dispatch.distance_km} km</Text>
              {"  · ETA ~"}
              <Text style={{ fontWeight: "900", color: T.navy }}>{data.dispatch.eta_min} min</Text>
            </Text>
          )}
        </View>
        <View style={s.mapBox}>
          {mapHtml ? (
            Platform.OS === "web" ? (
              // @ts-expect-error – iframe is available on web only
              <iframe srcDoc={mapHtml} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }} />
            ) : (
              <WebView
                originWhitelist={["*"]}
                source={{ html: mapHtml }}
                style={{ flex: 1 }}
                scrollEnabled={false}
                javaScriptEnabled
                domStorageEnabled
                setBuiltInZoomControls={false}
              />
            )
          ) : (
            <View style={s.mapEmpty}>
              <Ionicons name="location-outline" size={28} color={T.ink300} />
              <Text style={s.mapEmptyTitle}>No pickup coordinates</Text>
              <Text style={s.mapEmptySub}>The map will render once the customer sends lat/lng.</Text>
            </View>
          )}
        </View>
        <View style={s.legendRow}>
          <View style={s.legendItem}>
            <View style={[s.legendDot, { backgroundColor: T.ember }]} />
            <Text style={s.legendText}>Customer (C)</Text>
          </View>
          {pro?.lat !== null && pro?.lat !== undefined ? (
            <View style={s.legendItem}>
              <View style={[s.legendDot, { backgroundColor: T.emerald700 }]} />
              <Text style={s.legendText}>Pro (P)</Text>
            </View>
          ) : null}
        </View>
      </View>

      {/* Timeline */}
      <View style={s.card}>
        <View style={s.cardHead}>
          <View style={s.cardHeadTitle}>
            <Ionicons name="git-branch-outline" size={14} color={T.navy} />
            <Text style={s.cardHeadText}>Timeline</Text>
          </View>
          <Text style={s.distText}>{data.dispatch.total_offers} offer{data.dispatch.total_offers === 1 ? "" : "s"}</Text>
        </View>
        <View style={{ marginTop: 10 }}>
          {data.timeline.map((ev, idx) => (
            <View key={ev.key} style={s.tlRow}>
              <View style={s.tlLeft}>
                <View style={[s.tlDot, { borderColor: ev.done ? T.emerald700 : T.ink300 }]}>
                  {ev.done ? (
                    <Ionicons name="checkmark" size={12} color={T.emerald700} />
                  ) : (
                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: T.ink300 }} />
                  )}
                </View>
                {idx !== data.timeline.length - 1 && <View style={[s.tlBar, { backgroundColor: ev.done ? T.emerald200 : T.ink200 }]} />}
              </View>
              <View style={{ flex: 1, paddingBottom: 12 }}>
                <Text style={[s.tlLabel, { color: ev.done ? T.navy : T.ink400 }]}>{ev.label}</Text>
                <Text style={s.tlMeta}>
                  {ev.at ? `${fmtTime(ev.at)} · ${relTime(ev.at)}` : "Pending"}
                  {ev.actor ? `  ·  ${ev.actor}` : ""}
                </Text>
                {ev.meta ? <Text style={s.tlMetaSecondary}>{ev.meta}</Text> : null}
              </View>
            </View>
          ))}
        </View>
      </View>

      {/* Assigned pro card */}
      <View style={s.card}>
        <View style={s.cardHead}>
          <View style={s.cardHeadTitle}>
            <Ionicons name="person-outline" size={14} color={T.navy} />
            <Text style={s.cardHeadText}>Assigned pro</Text>
          </View>
        </View>
        {pro ? (
          <View style={{ marginTop: 10 }}>
            <View style={s.proHead}>
              <View style={s.proAvatar}>
                <Text style={s.proAvatarText}>{pro.name?.[0]?.toUpperCase() || "P"}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Text style={s.proName} numberOfLines={1}>{pro.name}</Text>
                  <View style={[s.onlineDot, { backgroundColor: pro.online ? T.emerald500 : T.ink300 }]} />
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}>
                  {(() => {
                    const jsty = STATUS_COLOR[pro.current_job_status] || { bg: T.ink100, fg: T.ink700 };
                    return (
                      <View style={[s.jobPill, { backgroundColor: jsty.bg }]}>
                        <Text style={[s.jobPillText, { color: jsty.fg }]}>{pro.current_job_status.toUpperCase()}</Text>
                      </View>
                    );
                  })()}
                  {pro.rating !== null && (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
                      <Ionicons name="star" size={10} color="#F59E0B" />
                      <Text style={{ fontSize: 10, color: T.ink500, fontWeight: "800" }}>{pro.rating?.toFixed(1)}</Text>
                    </View>
                  )}
                </View>
              </View>
            </View>
            {pro.phone ? (
              <TouchableOpacity style={s.proContactRow} onPress={() => Linking.openURL(`tel:${pro.phone}`)}>
                <Ionicons name="call-outline" size={12} color={T.ink500} />
                <Text style={s.proContactText}>{pro.phone}</Text>
              </TouchableOpacity>
            ) : null}
            {pro.email ? (
              <TouchableOpacity style={s.proContactRow} onPress={() => Linking.openURL(`mailto:${pro.email}`)}>
                <Ionicons name="mail-outline" size={12} color={T.ink500} />
                <Text style={s.proContactText}>{pro.email}</Text>
              </TouchableOpacity>
            ) : null}
            {pro.lat !== null && pro.lng !== null && (
              <Text style={s.proCoords}>
                <Text style={{ fontWeight: "900" }}>Coords:</Text> {pro.lat?.toFixed(5)}, {pro.lng?.toFixed(5)}
                {pro.last_seen_at ? `  ·  last seen ${relTime(pro.last_seen_at)}` : ""}
              </Text>
            )}
          </View>
        ) : (
          <View style={s.warnBox}>
            <Ionicons name="alert-circle" size={14} color={T.amber800} />
            <View style={{ flex: 1 }}>
              <Text style={s.warnTitle}>Awaiting dispatch</Text>
              <Text style={s.warnBody}>No pro has been offered this booking yet.</Text>
            </View>
          </View>
        )}
      </View>

      {/* Customer */}
      <View style={s.card}>
        <View style={s.cardHead}>
          <View style={s.cardHeadTitle}>
            <Ionicons name="person-outline" size={14} color={T.navy} />
            <Text style={s.cardHeadText}>Customer</Text>
          </View>
        </View>
        <View style={{ marginTop: 10 }}>
          <InfoRow icon="person" text={b.customer.name || "Anon"} />
          {b.customer.email ? <InfoRow icon="mail" text={b.customer.email} onPress={() => Linking.openURL(`mailto:${b.customer.email}`)} /> : null}
          {b.customer.phone ? <InfoRow icon="call" text={b.customer.phone} onPress={() => Linking.openURL(`tel:${b.customer.phone}`)} /> : null}
          <InfoRow icon="time" text={`Requested ${b.preferred_date || "ASAP"} ${b.preferred_time || ""}`.trim()} />
          <InfoRow icon="location" text={b.pickup.address || b.pickup.location_text || "No address given"} />
        </View>
        {b.notes ? <View style={s.notesBox}><Text style={s.notesText}>“{b.notes}”</Text></View> : null}
        {Object.keys(b.booking_fields || {}).length > 0 && (
          <View style={{ marginTop: 12 }}>
            <Text style={s.miniHead}>SERVICE DETAILS</Text>
            <View style={s.fieldGrid}>
              {Object.entries(b.booking_fields).map(([k, v]) => (
                <View key={k} style={s.fieldChip}>
                  <Text style={s.fieldChipKey}>{k.replace(/_/g, " ").toUpperCase()}</Text>
                  <Text style={s.fieldChipVal} numberOfLines={1}>{String(v)}</Text>
                </View>
              ))}
            </View>
          </View>
        )}
      </View>

      {/* Offer history */}
      {data.offer_history.length > 0 && (
        <View style={s.card}>
          <View style={s.cardHead}>
            <View style={s.cardHeadTitle}>
              <Ionicons name="radio-outline" size={14} color={T.navy} />
              <Text style={s.cardHeadText}>Dispatch history</Text>
            </View>
          </View>
          <View style={{ marginTop: 10, gap: 6 }}>
            {data.offer_history.map((j) => {
              const jsty = STATUS_COLOR[j.status] || { bg: T.ink100, fg: T.ink700 };
              return (
                <View key={j.job_id} style={s.historyRow}>
                  <View style={[s.jobPill, { backgroundColor: jsty.bg }]}>
                    <Text style={[s.jobPillText, { color: jsty.fg }]}>{j.status.toUpperCase()}</Text>
                  </View>
                  <Text style={s.historyName} numberOfLines={1}>{j.mechanic_name}</Text>
                  <Text style={s.historyTime}>{relTime(j.offered_at)}</Text>
                </View>
              );
            })}
          </View>
        </View>
      )}

      <View style={{ height: 40 }} />
    </AdminShell>
  );
}

function InfoRow({ icon, text, onPress }: { icon: keyof typeof Ionicons.glyphMap; text: string; onPress?: () => void }) {
  const RowInner = (
    <View style={s.infoRow}>
      <Ionicons name={icon} size={12} color={T.ink400} />
      <Text style={s.infoRowText} numberOfLines={1}>{text}</Text>
    </View>
  );
  return onPress ? <TouchableOpacity onPress={onPress}>{RowInner}</TouchableOpacity> : RowInner;
}

const s = StyleSheet.create({
  headerRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 4 },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: T.ink50, borderWidth: 1, borderColor: T.ink200 },
  backBtnText: { color: T.navy, fontSize: 11, fontWeight: "900" },
  h1: { color: T.navy, fontSize: 26, fontWeight: "900", letterSpacing: -0.8, lineHeight: 30 },
  sub: { color: T.ink500, fontSize: 11, marginTop: 2 },

  liveRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12, flexWrap: "wrap" },
  livePill: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 100, borderWidth: 1 },
  livePillOn: { backgroundColor: T.emerald50, borderColor: T.emerald200 },
  livePillOff: { backgroundColor: T.ink50, borderColor: T.ink200 },
  liveDot: { width: 6, height: 6, borderRadius: 3 },
  liveText: { fontSize: 10, fontWeight: "900", letterSpacing: 0.5 },
  refreshBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: T.ink50, borderWidth: 1, borderColor: T.ink200 },
  refreshText: { color: T.navy, fontSize: 11, fontWeight: "800" },
  lastUpdText: { color: T.ink400, fontSize: 10 },

  statusRow: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap", marginTop: 12 },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 100 },
  statusPillText: { fontSize: 9, fontWeight: "900", letterSpacing: 0.8 },
  iconMeta: { flexDirection: "row", alignItems: "center", gap: 4 },
  iconMetaText: { color: T.ink500, fontSize: 11 },

  card: { backgroundColor: "#fff", borderWidth: 1, borderColor: T.ink200, borderRadius: 16, padding: 14, marginTop: 14 },
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  cardHeadTitle: { flexDirection: "row", alignItems: "center", gap: 6 },
  cardHeadText: { color: T.navy, fontSize: 11, fontWeight: "900", letterSpacing: 1 },
  distText: { color: T.ink500, fontSize: 10 },

  mapBox: { marginTop: 10, borderRadius: 12, overflow: "hidden", backgroundColor: T.ink50, aspectRatio: 16 / 10, borderWidth: 1, borderColor: T.ink200 },
  mapEmpty: { flex: 1, alignItems: "center", justifyContent: "center", padding: 20 },
  mapEmptyTitle: { color: T.navy, fontSize: 12, fontWeight: "900", marginTop: 8 },
  mapEmptySub: { color: T.ink500, fontSize: 10, textAlign: "center", marginTop: 2 },
  legendRow: { flexDirection: "row", gap: 12, marginTop: 8 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 10, color: T.ink500, fontWeight: "700" },

  tlRow: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  tlLeft: { alignItems: "center", width: 22 },
  tlDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  tlBar: { width: 2, flex: 1, marginTop: 2 },
  tlLabel: { fontSize: 13, fontWeight: "900" },
  tlMeta: { fontSize: 10, color: T.ink500, marginTop: 2 },
  tlMetaSecondary: { fontSize: 10, color: T.ink400, marginTop: 1, fontStyle: "italic" },

  proHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  proAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: T.navy, alignItems: "center", justifyContent: "center" },
  proAvatarText: { color: "#fff", fontWeight: "900", fontSize: 16 },
  proName: { color: T.navy, fontSize: 15, fontWeight: "900" },
  onlineDot: { width: 8, height: 8, borderRadius: 4 },
  jobPill: { paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 },
  jobPillText: { fontSize: 8, fontWeight: "900", letterSpacing: 0.5 },
  proContactRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 },
  proContactText: { color: T.navy, fontSize: 12, fontWeight: "700" },
  proCoords: { color: T.ink500, fontSize: 10, marginTop: 8 },

  infoRow: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 3 },
  infoRowText: { color: T.ink700, fontSize: 12, flexShrink: 1 },
  notesBox: { marginTop: 10, padding: 10, borderRadius: 10, backgroundColor: T.ink50, borderWidth: 1, borderColor: T.ink200 },
  notesText: { color: T.ink700, fontSize: 11, fontStyle: "italic" },

  miniHead: { color: T.ink500, fontSize: 9, fontWeight: "900", letterSpacing: 1 },
  fieldGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
  fieldChip: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: T.ink50, borderWidth: 1, borderColor: T.ink200, minWidth: "48%", flex: 1 },
  fieldChipKey: { fontSize: 8, fontWeight: "900", color: T.ink500, letterSpacing: 0.5 },
  fieldChipVal: { fontSize: 11, fontWeight: "800", color: T.navy, marginTop: 1 },

  historyRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: T.ink50, borderWidth: 1, borderColor: T.ink200 },
  historyName: { flex: 1, color: T.navy, fontSize: 12, fontWeight: "800" },
  historyTime: { color: T.ink500, fontSize: 10 },

  warnBox: { marginTop: 10, flexDirection: "row", gap: 8, padding: 12, borderRadius: 12, backgroundColor: T.amber100, borderColor: T.amber100, borderWidth: 1 },
  warnTitle: { color: T.amber800, fontSize: 13, fontWeight: "900" },
  warnBody: { color: T.amber800, fontSize: 11, marginTop: 2 },

  errBox: { flexDirection: "row", gap: 10, padding: 16, borderRadius: 16, backgroundColor: T.rose50, borderColor: T.rose200, borderWidth: 1, marginTop: 20 },
  errTitle: { color: T.rose700, fontSize: 14, fontWeight: "900" },
  errBody: { color: T.rose700, fontSize: 11, marginTop: 4 },
  errLink: { color: T.navy, fontSize: 12, fontWeight: "800", textDecorationLine: "underline" },
});

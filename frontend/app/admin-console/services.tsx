/**
 * Admin — Services & Categories list (1:1 port of /admin/services on website).
 *
 * Endpoint: GET /api/admin/services
 * Functions: View list, view sub-services per category.
 * Full CRUD edit form is deferred — admins can manage details via website CMS.
 */
import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, RefreshControl,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AdminShell, { ADMIN_THEME as T } from "@/src/components/AdminShell";
import { Catalog, type ServiceCategory } from "@/src/services/website";

type Cat = ServiceCategory & { subCount?: number };

export default function AdminServices() {
  const [cats, setCats] = useState<Cat[]>([]);
  const [expanded, setExpanded] = useState<Record<string, { name: string; min: number | null; max: number | null }[]>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const tree = await Catalog.categories();
      // Best-effort: also fetch sub counts in parallel.
      const detailed = await Promise.all(tree.map(async (c) => {
        try { const r = await Catalog.category(c.slug); return { ...c, subCount: (r.subservices || []).length }; }
        catch { return { ...c, subCount: 0 }; }
      }));
      setCats(detailed);
    } catch { setCats([]); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const toggle = async (slug: string) => {
    if (expanded[slug]) {
      const cp = { ...expanded }; delete cp[slug]; setExpanded(cp); return;
    }
    try {
      const r = await Catalog.category(slug);
      const subs = (r.subservices || []).map((sub: any) => ({
        name: sub.name, min: sub.min_price_kobo ?? null, max: sub.max_price_kobo ?? null,
      }));
      setExpanded({ ...expanded, [slug]: subs });
    } catch {}
  };

  const naira = (k: number | null) => k == null ? "—" : `\u20A6${(k / 100).toLocaleString()}`;

  return (
    <AdminShell refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={T.navy} />}>
      <View style={s.head}>
        <Text style={s.h1}>Services.</Text>
        <Text style={s.sub}>{cats.length} categories · live from PostgreSQL catalog.</Text>
      </View>
      {loading ? <View style={{ paddingTop: 32, alignItems: "center" }}><ActivityIndicator color={T.navy} /></View> :
        cats.length === 0 ? <View style={s.empty}><Ionicons name="pricetag-outline" size={42} color={T.ink400} /><Text style={s.emptyTitle}>No services yet</Text></View> :
        <View style={{ gap: 10 }}>
          {cats.map((c) => (
            <View key={c.slug} style={s.card}>
              <TouchableOpacity onPress={() => toggle(c.slug)} style={s.cardHead} activeOpacity={0.7}>
                <View style={s.iconBox}><Ionicons name="pricetag" size={16} color={T.navy} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.cardName}>{c.name}</Text>
                  <Text style={s.cardSub} numberOfLines={2}>{c.short_description}</Text>
                </View>
                <View style={s.countBadge}><Text style={s.countText}>{c.subCount ?? 0}</Text></View>
                <Ionicons name={expanded[c.slug] ? "chevron-up" : "chevron-down"} size={16} color={T.ink500} />
              </TouchableOpacity>
              {expanded[c.slug] && (
                <View style={s.subs}>
                  {expanded[c.slug].length === 0 ? <Text style={s.subEmpty}>No sub-services.</Text> :
                    expanded[c.slug].map((sub, i) => (
                      <View key={i} style={s.subRow}>
                        <Text style={s.subName} numberOfLines={1}>{sub.name}</Text>
                        <Text style={s.subPrice}>{naira(sub.min)} – {naira(sub.max)}</Text>
                      </View>
                    ))
                  }
                </View>
              )}
            </View>
          ))}
        </View>
      }
      <View style={s.note}>
        <Ionicons name="information-circle-outline" size={14} color={T.ink500} />
        <Text style={s.noteText}>Edit services, prices and images via the website CMS. Changes propagate to mobile automatically.</Text>
      </View>
    </AdminShell>
  );
}

const s = StyleSheet.create({
  head: { marginBottom: 14 },
  h1: { fontSize: 22, fontWeight: "900", color: T.ink900, letterSpacing: -0.6 },
  sub: { fontSize: 12, color: T.ink500, marginTop: 3 },
  empty: { alignItems: "center", paddingVertical: 36, gap: 8 },
  emptyTitle: { color: T.ink900, fontSize: 14, fontWeight: "800" },
  card: { borderRadius: 14, backgroundColor: T.white, borderWidth: 1, borderColor: T.ink200, overflow: "hidden" },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14 },
  iconBox: { width: 36, height: 36, borderRadius: 10, backgroundColor: T.ink100, alignItems: "center", justifyContent: "center" },
  cardName: { color: T.ink900, fontSize: 14, fontWeight: "900" },
  cardSub: { color: T.ink500, fontSize: 11.5, marginTop: 2 },
  countBadge: { backgroundColor: T.navy, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 100 },
  countText: { color: T.white, fontSize: 10, fontWeight: "900" },
  subs: { paddingHorizontal: 14, paddingBottom: 12, gap: 4 },
  subRow: { flexDirection: "row", paddingVertical: 7, borderTopWidth: 1, borderTopColor: T.ink100, gap: 8 },
  subName: { flex: 1, color: T.navy, fontSize: 12, fontWeight: "700" },
  subPrice: { color: T.ink500, fontSize: 11, fontWeight: "800" },
  subEmpty: { color: T.ink500, fontSize: 12, fontStyle: "italic", paddingVertical: 6 },
  note: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 16, padding: 12, backgroundColor: T.ink100, borderRadius: 10 },
  noteText: { flex: 1, color: T.ink500, fontSize: 11, lineHeight: 16 },
});

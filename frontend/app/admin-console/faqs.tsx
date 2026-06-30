/**
 * Admin — FAQs CRUD per sub-service.
 *
 * Two-step flow:
 *   1. Pick a sub-service (loads all categories + subs from /api/services).
 *   2. List, add, edit, delete FAQs for that sub-service.
 *
 * API:
 *   GET    /api/admin/service-faqs?slug=...
 *   POST   /api/admin/service-faqs    { slug, question, answer, display_order? }
 *   PATCH  /api/admin/service-faqs    { id, question?, answer?, display_order? }
 *   DELETE /api/admin/service-faqs    { id }
 */
import { useEffect, useState, useCallback, useMemo } from "react";
import {
  View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator,
  RefreshControl, Alert, TextInput, Modal, KeyboardAvoidingView, Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/src/api";
import { websiteApi } from "@/src/services/website";

type SubOption = { slug: string; name: string; parent_name: string };
type Faq = { id: number; serviceSlug: string; question: string; answer: string; displayOrder: number };

export default function AdminFaqs() {
  const router = useRouter();
  const [subs, setSubs] = useState<SubOption[]>([]);
  const [activeSlug, setActiveSlug] = useState<string>("");
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [loadingSubs, setLoadingSubs] = useState(true);
  const [loadingFaqs, setLoadingFaqs] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Faq | null>(null);
  const [draft, setDraft] = useState({ question: "", answer: "", display_order: "0" });
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [query, setQuery] = useState("");

  // ─── load all sub-services ───────────────────────────────────────────
  const loadSubs = useCallback(async () => {
    try {
      const r = await websiteApi.get("/services?include=all");
      const cats = Array.isArray(r.data?.categories) ? r.data.categories : [];
      const list: SubOption[] = [];
      for (const c of cats) {
        for (const s of (c.subservices || [])) {
          list.push({ slug: s.slug, name: s.name, parent_name: c.name });
        }
      }
      setSubs(list);
      if (!activeSlug && list.length) setActiveSlug(list[0].slug);
    } catch (e: any) {
      setError(e?.response?.data?.error || e?.message || "Failed to load services");
    } finally {
      setLoadingSubs(false);
    }
  }, [activeSlug]);
  useEffect(() => { loadSubs(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── load FAQs for active sub-service ────────────────────────────────
  const loadFaqs = useCallback(async () => {
    if (!activeSlug) return;
    setLoadingFaqs(true);
    try {
      const r = await websiteApi.get(`/admin/service-faqs?slug=${encodeURIComponent(activeSlug)}`);
      setFaqs(Array.isArray(r.data?.faqs) ? r.data.faqs : []);
      setError("");
    } catch (e: any) {
      const status = e?.response?.status;
      setError(status === 403 ? "Admin access only." : (e?.response?.data?.error || "Failed to load FAQs"));
    } finally {
      setLoadingFaqs(false);
      setRefreshing(false);
    }
  }, [activeSlug]);
  useEffect(() => { loadFaqs(); }, [loadFaqs]);

  const openCreate = () => {
    setEditing(null);
    setDraft({ question: "", answer: "", display_order: String(faqs.length) });
    setEditorOpen(true);
  };
  const openEdit = (f: Faq) => {
    setEditing(f);
    setDraft({ question: f.question, answer: f.answer, display_order: String(f.displayOrder) });
    setEditorOpen(true);
  };

  const save = async () => {
    const q = draft.question.trim();
    const a = draft.answer.trim();
    if (!q || !a) { Alert.alert("Missing fields", "Question and answer are required."); return; }
    setSaving(true);
    try {
      if (editing) {
        const r = await websiteApi.patch("/admin/service-faqs", {
          id: editing.id,
          question: q,
          answer: a,
          display_order: Number(draft.display_order) || 0,
        });
        const updated = r.data?.faq as Faq;
        setFaqs((rs) => rs.map((x) => (x.id === editing.id ? updated : x)));
      } else {
        const r = await websiteApi.post("/admin/service-faqs", {
          slug: activeSlug,
          question: q,
          answer: a,
          display_order: Number(draft.display_order) || 0,
        });
        const created = r.data?.faq as Faq;
        setFaqs((rs) => [...rs, created].sort((x, y) => x.displayOrder - y.displayOrder));
      }
      setEditorOpen(false);
    } catch (e: any) {
      Alert.alert("Could not save", e?.response?.data?.error || "Try again.");
    } finally {
      setSaving(false);
    }
  };

  const remove = (f: Faq) => {
    Alert.alert("Delete FAQ?", "This cannot be undone.", [
      { text: "Keep" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          setBusyId(f.id);
          try {
            await websiteApi.delete("/admin/service-faqs", { data: { id: f.id } });
            setFaqs((rs) => rs.filter((x) => x.id !== f.id));
          } catch (e: any) {
            Alert.alert("Could not delete", e?.response?.data?.error || "Try again.");
          } finally {
            setBusyId(null);
          }
        },
      },
    ]);
  };

  const filteredSubs = useMemo(() => {
    const ql = query.trim().toLowerCase();
    if (!ql) return subs;
    return subs.filter((s) => s.name.toLowerCase().includes(ql) || s.slug.includes(ql) || s.parent_name.toLowerCase().includes(ql));
  }, [subs, query]);
  const active = subs.find((s) => s.slug === activeSlug) || null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID="admin-faqs">
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView edges={["top"]} style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} testID="faqs-back">
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>FAQs</Text>
        <TouchableOpacity onPress={openCreate} disabled={!activeSlug} style={[styles.addBtn, !activeSlug && { opacity: 0.4 }]} testID="faqs-add">
          <Ionicons name="add" size={20} color={colors.onPrimary} />
        </TouchableOpacity>
      </SafeAreaView>

      <View style={styles.subBar}>
        <View style={styles.subSearchWrap}>
          <Ionicons name="search" size={14} color={colors.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Filter sub-service…"
            placeholderTextColor={colors.textMuted}
            style={styles.subSearch}
            autoCorrect={false}
            autoCapitalize="none"
            testID="sub-filter"
          />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 16 }}>
          {loadingSubs ? <ActivityIndicator color={colors.primary} /> : null}
          {filteredSubs.map((s) => (
            <TouchableOpacity
              key={s.slug}
              onPress={() => setActiveSlug(s.slug)}
              style={[styles.subPill, s.slug === activeSlug && styles.subPillActive]}
              testID={`sub-pill-${s.slug}`}
            >
              <Text style={[styles.subPillText, s.slug === activeSlug && styles.subPillTextActive]} numberOfLines={1}>{s.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadFaqs(); }} tintColor={colors.textDim} />
        }
      >
        {active ? (
          <Text style={styles.metaLine}>
            {active.parent_name} › {active.name} — {faqs.length} FAQ{faqs.length === 1 ? "" : "s"}
          </Text>
        ) : null}

        {loadingFaqs ? (
          <View style={{ paddingTop: 40, alignItems: "center" }}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : error ? (
          <View style={styles.empty}>
            <Ionicons name="cloud-offline-outline" size={42} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>Could not load</Text>
            <Text style={styles.emptySub}>{error}</Text>
          </View>
        ) : faqs.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="help-circle-outline" size={42} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No FAQs yet</Text>
            <Text style={styles.emptySub}>Tap + to add the first one.</Text>
          </View>
        ) : (
          faqs.map((f) => (
            <View key={f.id} style={styles.card} testID={`faq-${f.id}`}>
              <View style={styles.cardHead}>
                <Text style={styles.qNum}>#{f.displayOrder}</Text>
                <Text style={styles.qText} numberOfLines={3}>{f.question}</Text>
              </View>
              <Text style={styles.aText} numberOfLines={6}>{f.answer}</Text>
              <View style={styles.cardFoot}>
                <TouchableOpacity onPress={() => openEdit(f)} style={styles.btnGhost} testID={`faq-edit-${f.id}`}>
                  <Ionicons name="pencil-outline" size={14} color={colors.text} />
                  <Text style={styles.btnGhostText}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => remove(f)} style={[styles.btnGhost, { borderColor: colors.borderSoft }]} disabled={busyId === f.id} testID={`faq-delete-${f.id}`}>
                  {busyId === f.id ? <ActivityIndicator size="small" color={colors.text} /> : (
                    <>
                      <Ionicons name="trash-outline" size={14} color={colors.text} />
                      <Text style={styles.btnGhostText}>Delete</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      {/* Editor modal */}
      <Modal visible={editorOpen} animationType="slide" transparent onRequestClose={() => setEditorOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.modalRoot}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>{editing ? "Edit FAQ" : "New FAQ"}</Text>
              <TouchableOpacity onPress={() => setEditorOpen(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
              <View style={styles.field}>
                <Text style={styles.fieldLabel}>QUESTION</Text>
                <TextInput
                  value={draft.question}
                  onChangeText={(v) => setDraft({ ...draft, question: v.slice(0, 240) })}
                  placeholder="e.g. How long does the service take?"
                  placeholderTextColor={colors.textMuted}
                  style={styles.input}
                  multiline
                  testID="faq-question"
                />
              </View>
              <View style={styles.field}>
                <Text style={styles.fieldLabel}>ANSWER</Text>
                <TextInput
                  value={draft.answer}
                  onChangeText={(v) => setDraft({ ...draft, answer: v.slice(0, 4000) })}
                  placeholder="Type a clear, helpful answer…"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, styles.textarea]}
                  multiline
                  testID="faq-answer"
                />
              </View>
              <View style={styles.field}>
                <Text style={styles.fieldLabel}>DISPLAY ORDER</Text>
                <TextInput
                  value={draft.display_order}
                  onChangeText={(v) => setDraft({ ...draft, display_order: v.replace(/[^0-9]/g, "") })}
                  placeholder="0"
                  placeholderTextColor={colors.textMuted}
                  style={styles.input}
                  keyboardType="number-pad"
                  testID="faq-order"
                />
              </View>
            </ScrollView>
            <View style={styles.modalFoot}>
              <TouchableOpacity onPress={() => setEditorOpen(false)} style={styles.btnGhost} disabled={saving}>
                <Text style={styles.btnGhostText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={save} style={styles.btnPrimary} disabled={saving} testID="faq-save">
                {saving ? <ActivityIndicator size="small" color={colors.onPrimary} /> : (
                  <Text style={styles.btnPrimaryText}>{editing ? "Save" : "Create"}</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingBottom: 10, backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  backBtn: { width: 36, height: 36, borderRadius: 100, justifyContent: "center", alignItems: "center", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft },
  headerTitle: { flex: 1, color: colors.text, fontSize: 16, fontWeight: "900", textAlign: "center" },
  addBtn: { width: 36, height: 36, borderRadius: 100, justifyContent: "center", alignItems: "center", backgroundColor: colors.primary },

  subBar: { paddingTop: 10, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: colors.borderSoft, gap: 8 },
  subSearchWrap: { marginHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 100, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft },
  subSearch: { flex: 1, color: colors.text, fontSize: 13, paddingVertical: 0 },
  subPill: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 100, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft, maxWidth: 200 },
  subPillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  subPillText: { color: colors.textDim, fontSize: 12, fontWeight: "700" },
  subPillTextActive: { color: colors.onPrimary, fontWeight: "900" },

  metaLine: { color: colors.textDim, fontSize: 11, fontWeight: "700" },
  card: { padding: 14, backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.borderSoft, gap: 8 },
  cardHead: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  qNum: { color: colors.textDim, fontSize: 11, fontWeight: "900", marginTop: 2 },
  qText: { flex: 1, color: colors.text, fontSize: 14, fontWeight: "800", lineHeight: 19 },
  aText: { color: colors.textDim, fontSize: 13, lineHeight: 18 },
  cardFoot: { flexDirection: "row", justifyContent: "flex-end", gap: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.borderSoft },
  btnGhost: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 100, borderWidth: 1, borderColor: colors.borderSoft },
  btnGhostText: { color: colors.text, fontSize: 12, fontWeight: "900" },
  btnPrimary: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 18, paddingVertical: 9, borderRadius: 100, backgroundColor: colors.primary, minWidth: 100, justifyContent: "center" },
  btnPrimaryText: { color: colors.onPrimary, fontSize: 13, fontWeight: "900" },

  modalRoot: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end" },
  modalCard: { backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: "90%" },
  modalHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 16, borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  modalTitle: { color: colors.text, fontSize: 16, fontWeight: "900" },
  field: { gap: 6 },
  fieldLabel: { color: colors.textDim, fontSize: 10, fontWeight: "900", letterSpacing: 1.2 },
  input: { backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1, borderColor: colors.borderSoft, paddingHorizontal: 12, paddingVertical: 10, color: colors.text, fontSize: 14 },
  textarea: { minHeight: 120, textAlignVertical: "top" },
  modalFoot: { flexDirection: "row", justifyContent: "flex-end", gap: 10, padding: 16, borderTopWidth: 1, borderTopColor: colors.borderSoft },

  empty: { padding: 40, alignItems: "center", gap: 8 },
  emptyTitle: { color: colors.text, fontSize: 14, fontWeight: "800" },
  emptySub: { color: colors.textDim, fontSize: 13, textAlign: "center" },
});

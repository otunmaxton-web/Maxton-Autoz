/**
 * Customer Messages — mirrors the pro Messages screen. Talks to the SAME
 * Netlify endpoint (/api/pro/messages) since the messages table is shared
 * between customers and pros; the endpoint just filters by the caller's
 * user id, so both sides see the same conversation from their own POV.
 */
import { useEffect, useState, useCallback, useRef } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, TextInput, Platform, Alert, FlatList } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, useRouter, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/src/api";
import { Pro } from "@/src/services/website";
import { useAuth } from "@/src/context/AuthContext";

type Thread = { other_user_id: number; other_name: string; other_email: string; last_body: string; last_at: string; unread: number };
type Msg = { id: number; booking_id: number | null; from_user_id: number; to_user_id: number; body: string; image_url: string | null; created_at: string; read_at: string | null };

export default function CustomerMessages() {
  const router = useRouter();
  const params = useLocalSearchParams<{ other?: string; name?: string }>();
  const { user } = useAuth();
  const [threads, setThreads] = useState<Thread[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<{ id: number; name: string } | null>(
    params.other ? { id: Number(params.other), name: String(params.name || "Chat") } : null,
  );
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [msgsLoading, setMsgsLoading] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const pollRef = useRef<any>(null);

  const loadThreads = useCallback(async () => {
    try { const t = await Pro.messageThreads(); setThreads(t); }
    catch { /* silent */ }
    finally { setLoading(false); }
  }, []);
  const loadMsgs = useCallback(async (otherId: number) => {
    try { const m = await Pro.messages(otherId); setMsgs(m); }
    catch { /* silent */ }
  }, []);

  useEffect(() => { loadThreads(); }, [loadThreads]);
  useEffect(() => {
    if (!selected) return;
    setMsgsLoading(true);
    loadMsgs(selected.id).finally(() => setMsgsLoading(false));
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(() => { loadMsgs(selected.id); loadThreads(); }, 8000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [selected, loadMsgs, loadThreads]);

  async function send() {
    if (!selected) return;
    const body = input.trim();
    if (!body) return;
    setSending(true); setInput("");
    const tempId = -Date.now();
    const myId = Number(user?.user_id) || 0;
    setMsgs((prev) => [...prev, { id: tempId, booking_id: null, from_user_id: myId, to_user_id: selected.id, body, image_url: null, created_at: new Date().toISOString(), read_at: null }]);
    try { await Pro.sendMessage(selected.id, body); await loadMsgs(selected.id); }
    catch (e: any) {
      const msg = e?.response?.data?.error || e?.message || "Send failed";
      if (Platform.OS === "web") window.alert(msg); else Alert.alert("Error", msg);
      setMsgs((prev) => prev.filter((m) => m.id !== tempId));
    } finally { setSending(false); }
  }

  if (loading) return <SafeAreaView style={s.c}><View style={s.center}><ActivityIndicator color={colors.primary} /></View></SafeAreaView>;

  if (!selected) {
    return (
      <SafeAreaView style={s.c} edges={["top"]} testID="customer-messages">
        <Stack.Screen options={{ headerShown: false }} />
        <View style={s.header}><Text style={s.title}>Messages</Text></View>
        {threads.length === 0 ? (
          <View style={s.emptyBox}>
            <Ionicons name="chatbubbles-outline" color={colors.textDim} size={48} />
            <Text style={{ color: colors.text, fontWeight: "700", marginTop: 12 }}>No conversations yet</Text>
            <Text style={{ color: colors.textDim, marginTop: 4, textAlign: "center" }}>When a professional accepts one of your service requests you'll be able to chat with them here.</Text>
            <TouchableOpacity onPress={() => router.push("/(customer)/home" as any)} style={s.emptyBtn}><Text style={s.emptyBtnTxt}>Book a service</Text></TouchableOpacity>
          </View>
        ) : (
          <FlatList
            data={threads}
            keyExtractor={(t) => String(t.other_user_id)}
            renderItem={({ item }) => (
              <TouchableOpacity onPress={() => setSelected({ id: item.other_user_id, name: item.other_name || item.other_email })} style={s.threadRow}>
                <View style={s.avatar}><Text style={s.avatarTxt}>{(item.other_name || "?").slice(0, 1).toUpperCase()}</Text></View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                    <Text style={s.threadName} numberOfLines={1}>{item.other_name || item.other_email}</Text>
                    <Text style={s.threadTime}>{fmtTime(item.last_at)}</Text>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", marginTop: 2 }}>
                    <Text style={s.threadPreview} numberOfLines={1}>{item.last_body || "(image)"}</Text>
                    {item.unread > 0 && <View style={s.unreadDot}><Text style={s.unreadTxt}>{item.unread}</Text></View>}
                  </View>
                </View>
              </TouchableOpacity>
            )}
          />
        )}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.c} edges={["top"]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={s.header}>
        <TouchableOpacity onPress={() => setSelected(null)} style={s.backBtn}><Ionicons name="chevron-back" color={colors.text} size={22} /></TouchableOpacity>
        <View style={s.avatar}><Text style={s.avatarTxt}>{selected.name.slice(0, 1).toUpperCase()}</Text></View>
        <Text style={[s.title, { marginLeft: 4 }]} numberOfLines={1}>{selected.name}</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 20 }} ref={(r) => { if (r) setTimeout(() => r.scrollToEnd({ animated: false }), 50); }}>
        {msgsLoading ? <ActivityIndicator color={colors.primary} /> : msgs.map((m) => {
          const mine = m.from_user_id === Number(user?.user_id);
          return (
            <View key={m.id} style={[s.bubbleRow, mine && { justifyContent: "flex-end" }]}>
              <View style={[s.bubble, mine ? s.bubbleMine : s.bubbleTheirs]}>
                <Text style={mine ? s.bubbleTxtMine : s.bubbleTxtTheirs}>{m.body}</Text>
                <Text style={mine ? s.bubbleTimeMine : s.bubbleTimeTheirs}>{fmtTime(m.created_at)}</Text>
              </View>
            </View>
          );
        })}
      </ScrollView>
      <View style={s.inputBar}>
        <TextInput value={input} onChangeText={setInput} placeholder="Type a message…" placeholderTextColor={colors.textDim} style={s.msgInput} testID="cust-message-input" />
        <TouchableOpacity onPress={send} disabled={sending || !input.trim()} style={s.sendBtn} testID="cust-message-send">
          <Ionicons name="send" color={"#fff"} size={18} />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

function fmtTime(iso: string) {
  try { const d = new Date(iso); const now = new Date(); const same = d.toDateString() === now.toDateString(); return same ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString([], { month: "short", day: "numeric" }); }
  catch { return ""; }
}

const s = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: { flexDirection: "row", alignItems: "center", padding: 14, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 8 },
  backBtn: { padding: 4 },
  title: { flex: 1, color: colors.text, fontSize: 18, fontWeight: "800" },
  emptyBox: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
  emptyBtn: { marginTop: 20, backgroundColor: colors.primary, paddingHorizontal: 22, paddingVertical: 12, borderRadius: 100 },
  emptyBtnTxt: { color: "#fff", fontWeight: "800" },
  threadRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.05)" },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(37,99,235,0.15)", alignItems: "center", justifyContent: "center" },
  avatarTxt: { color: colors.primary, fontWeight: "800", fontSize: 16 },
  threadName: { color: colors.text, fontWeight: "700", fontSize: 15, flex: 1 },
  threadTime: { color: colors.textDim, fontSize: 11 },
  threadPreview: { color: colors.textDim, fontSize: 13, flex: 1 },
  unreadDot: { backgroundColor: colors.primary, borderRadius: 10, minWidth: 20, height: 20, alignItems: "center", justifyContent: "center", paddingHorizontal: 6, marginLeft: 8 },
  unreadTxt: { color: "#fff", fontSize: 10, fontWeight: "900" },
  bubbleRow: { flexDirection: "row", marginBottom: 6 },
  bubble: { maxWidth: "78%", padding: 10, borderRadius: 16 },
  bubbleMine: { backgroundColor: colors.primary, borderBottomRightRadius: 4 },
  bubbleTheirs: { backgroundColor: colors.surface, borderBottomLeftRadius: 4, borderWidth: 1, borderColor: colors.border },
  bubbleTxtMine: { color: "#fff", fontSize: 14 },
  bubbleTxtTheirs: { color: colors.text, fontSize: 14 },
  bubbleTimeMine: { color: "rgba(255,255,255,0.7)", fontSize: 10, marginTop: 4, alignSelf: "flex-end" },
  bubbleTimeTheirs: { color: colors.textDim, fontSize: 10, marginTop: 4, alignSelf: "flex-end" },
  inputBar: { flexDirection: "row", padding: 10, gap: 8, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
  msgInput: { flex: 1, backgroundColor: "#1a1e28", borderRadius: 100, paddingHorizontal: 16, paddingVertical: 10, color: colors.text, borderWidth: 1, borderColor: colors.border },
  sendBtn: { backgroundColor: colors.primary, width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
});

import { useState, useEffect, useRef } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { api, colors } from "@/src/api";
import { track, FirebaseEvents } from "@/src/analytics";

type Msg = { role: "user" | "ai"; text: string };

const QUICK_PROMPTS = [
  "How do I book a tow truck?",
  "What's the price for a battery boost?",
  "How do I cancel a booking?",
  "My car won't start, what should I do?",
  "How do I become a Maxton service pro?",
  "Tell me about Maxton Premium",
];

export default function Max() {
  const router = useRouter();
  const [msgs, setMsgs] = useState<Msg[]>([
    { role: "ai", text: "Hi! I'm Max 👋 — your 24/7 Maxton Autoz support buddy. Ask me anything: how to book, pricing, account help, or what to do when your car gives trouble. I dey here for you 💙" },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const sessionId = useRef(`max_${Date.now()}`).current;
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => { setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100); }, [msgs]);

  const send = async (text?: string) => {
    const msg = (text ?? input).trim();
    if (!msg || busy) return;
    setInput("");
    setMsgs(m => [...m, { role: "user", text: msg }]);
    setBusy(true);
    try {
      const res = await api.post("/ai/max", { session_id: sessionId, message: msg });
      setMsgs(m => [...m, { role: "ai", text: res.data.reply }]);
      track("max_message", { length: msg.length });
    } catch {
      setMsgs(m => [...m, { role: "ai", text: "⚠️ Sorry, I'm having a moment. Try again in a few seconds, abeg." }]);
    }
    setBusy(false);
  };

  return (
    <SafeAreaView style={styles.c} testID="max-screen">
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} testID="max-back" style={{ marginBottom: 8 }}>
          <Text style={{ color: colors.primary, fontSize: 16 }}>← Back</Text>
        </TouchableOpacity>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={styles.avatar}><Text style={{ fontSize: 24 }}>💬</Text></View>
          <View>
            <Text style={styles.title}>Max</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <View style={styles.onlineDot} />
              <Text style={styles.subtitle}>Online · 24/7 support</Text>
            </View>
          </View>
        </View>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }} keyboardVerticalOffset={80}>
        <ScrollView ref={scrollRef} contentContainerStyle={{ padding: 16, paddingBottom: 24 }}>
          {msgs.map((m, i) => (
            <View key={i} style={[styles.bubble, m.role === "user" ? styles.userBub : styles.aiBub]} testID={`max-msg-${i}`}>
              <Text style={[styles.bubText, m.role === "user" && { color: "#fff" }]}>{m.text}</Text>
            </View>
          ))}
          {busy && (
            <View style={[styles.bubble, styles.aiBub, { flexDirection: "row", alignItems: "center", gap: 8 }]}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={{ color: colors.textDim }}>Max is typing...</Text>
            </View>
          )}

          {msgs.length === 1 && (
            <View style={styles.quickRow}>
              <Text style={styles.quickLabel}>QUICK QUESTIONS</Text>
              {QUICK_PROMPTS.map((q, i) => (
                <TouchableOpacity key={i} testID={`quick-${i}`} style={styles.quickChip} onPress={() => send(q)}>
                  <Text style={styles.quickText}>{q}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </ScrollView>

        <View style={styles.inputRow}>
          <TextInput
            testID="max-input"
            value={input}
            onChangeText={setInput}
            style={styles.input}
            placeholder="Ask Max anything..."
            placeholderTextColor={colors.textDim}
            multiline
          />
          <TouchableOpacity testID="max-send" style={styles.sendBtn} onPress={() => send()} disabled={busy}>
            <Text style={{ color: "#fff", fontWeight: "800", fontSize: 18 }}>{busy ? "..." : "→"}</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  header: { padding: 16, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: colors.border },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: colors.success },
  title: { color: "#fff", fontSize: 22, fontWeight: "900" },
  subtitle: { color: colors.textDim, fontSize: 12 },
  onlineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success },
  bubble: { padding: 14, borderRadius: 18, marginBottom: 10, maxWidth: "85%" },
  userBub: { backgroundColor: colors.primary, alignSelf: "flex-end", borderBottomRightRadius: 4 },
  aiBub: { backgroundColor: colors.surface, alignSelf: "flex-start", borderBottomLeftRadius: 4, borderWidth: 1, borderColor: colors.border },
  bubText: { color: "#fff", fontSize: 14, lineHeight: 20 },
  quickRow: { marginTop: 12, gap: 8 },
  quickLabel: { color: colors.textDim, fontSize: 10, fontWeight: "800", letterSpacing: 1.5, marginBottom: 6 },
  quickChip: { backgroundColor: colors.surface, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  quickText: { color: "#fff", fontSize: 13 },
  inputRow: { flexDirection: "row", padding: 12, borderTopWidth: 1, borderTopColor: colors.border, gap: 8, alignItems: "flex-end" },
  input: { flex: 1, backgroundColor: colors.surface, color: "#fff", padding: 12, borderRadius: 24, maxHeight: 100, borderWidth: 1, borderColor: colors.border, fontSize: 14 },
  sendBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
});

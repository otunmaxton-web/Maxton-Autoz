import { useState, useEffect, useRef } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, colors } from "@/src/api";
import { track, FirebaseEvents } from "@/src/analytics";

export default function Diagnose() {
  const [msgs, setMsgs] = useState<Msg[]>([
    { role: "ai", text: "Hi, I'm your Maxton AI mechanic. Tell me what's happening with your car — for example: \"My car won't start, I hear a clicking sound\"." },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const sessionId = useRef(`s_${Date.now()}`).current;
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => { setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100); }, [msgs]);

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    setMsgs(m => [...m, { role: "user", text }]);
    setBusy(true);
    try {
      const res = await api.post("/ai/diagnose", { session_id: sessionId, message: text });
      setMsgs(m => [...m, { role: "ai", text: res.data.reply }]);
    } catch (e: any) {
      setMsgs(m => [...m, { role: "ai", text: "⚠️ AI is busy. Please try again or book a Mobile Mechanic directly." }]);
    }
    setBusy(false);
  };

  return (
    <SafeAreaView style={styles.c} testID="diagnose-screen">
      <View style={styles.header}>
        <Text style={styles.title}>🤖 AI Mechanic</Text>
        <Text style={styles.sub}>Describe symptoms — get instant diagnosis</Text>
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }} keyboardVerticalOffset={80}>
        <ScrollView ref={scrollRef} contentContainerStyle={{ padding: 16, paddingBottom: 24 }}>
          {msgs.map((m, i) => (
            <View key={i} style={[styles.bubble, m.role === "user" ? styles.userBub : styles.aiBub]} testID={`msg-${i}`}>
              <Text style={[styles.bubText, m.role === "user" && { color: colors.text }]}>{m.text}</Text>
            </View>
          ))}
          {busy && <ActivityIndicator color={colors.primary} style={{ marginTop: 8 }} />}
        </ScrollView>
        <View style={styles.inputRow}>
          <TextInput
            testID="diagnose-input"
            value={input}
            onChangeText={setInput}
            style={styles.input}
            placeholder="What's wrong with your car?"
            placeholderTextColor={colors.textDim}
            multiline
          />
          <TouchableOpacity testID="diagnose-send" style={styles.sendBtn} onPress={send} disabled={busy}>
            <Text style={{ color: colors.text, fontWeight: "800" }}>{busy ? "..." : "→"}</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  header: { padding: 20, borderBottomWidth: 1, borderBottomColor: colors.border },
  title: { color: colors.text, fontSize: 24, fontWeight: "800" },
  sub: { color: colors.textDim, fontSize: 13, marginTop: 4 },
  bubble: { padding: 14, borderRadius: 16, marginBottom: 10, maxWidth: "85%" },
  userBub: { backgroundColor: colors.primary, alignSelf: "flex-end", borderBottomRightRadius: 4 },
  aiBub: { backgroundColor: colors.surface, alignSelf: "flex-start", borderBottomLeftRadius: 4, borderWidth: 1, borderColor: colors.border },
  bubText: { color: colors.text, fontSize: 14, lineHeight: 20 },
  inputRow: { flexDirection: "row", padding: 12, borderTopWidth: 1, borderTopColor: colors.border, gap: 8, alignItems: "flex-end" },
  input: { flex: 1, backgroundColor: colors.surface, color: colors.text, padding: 12, borderRadius: 24, maxHeight: 100, borderWidth: 1, borderColor: colors.border, fontSize: 14 },
  sendBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
});

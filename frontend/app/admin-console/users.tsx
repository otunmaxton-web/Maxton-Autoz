/**
 * Admin — Users (1:1 port of /admin/users on website).
 *
 * Endpoint: GET/PATCH/DELETE /api/admin/users
 */
import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator,
  RefreshControl, Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AdminShell, { ADMIN_THEME as T } from "@/src/components/AdminShell";
import { useAuth } from "@/src/context/AuthContext";
import { websiteApi } from "@/src/services/website";

type UserRow = { id: string; email: string; name: string; phone: string; role: "user" | "admin"; created_at: string };

export default function AdminUsers() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState("");
  const [busyId, setBusyId] = useState("");

  const load = useCallback(async () => {
    setErr("");
    try {
      const url = q.trim() ? `/admin/users?q=${encodeURIComponent(q.trim())}` : "/admin/users";
      const r = await websiteApi.get(url);
      setUsers(Array.isArray(r.data?.users) ? r.data.users : []);
    } catch (e: any) {
      setErr(e?.response?.status === 403 ? "Admin access only." : (e?.response?.data?.error || "Network error."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [q]);
  useEffect(() => { load(); }, [load]);

  const toggleRole = (u: UserRow) => {
    if (u.id === me?.id) return;
    const next = u.role === "admin" ? "user" : "admin";
    Alert.alert(`Change role?`, `${u.email} → ${next}`, [
      { text: "Cancel" },
      {
        text: "Confirm",
        onPress: async () => {
          setBusyId(u.id);
          try {
            await websiteApi.patch(`/admin/users?id=${u.id}`, { role: next });
            await load();
          } catch (e: any) {
            Alert.alert("Could not update", e?.response?.data?.error || "Try again.");
          } finally { setBusyId(""); }
        },
      },
    ]);
  };
  const remove = (u: UserRow) => {
    if (u.id === me?.id) return;
    Alert.alert("Delete user?", `Permanently delete ${u.email}?`, [
      { text: "Cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          setBusyId(u.id);
          try {
            await websiteApi.delete(`/admin/users?id=${u.id}`);
            await load();
          } catch (e: any) {
            Alert.alert("Could not delete", e?.response?.data?.error || "Try again.");
          } finally { setBusyId(""); }
        },
      },
    ]);
  };

  return (
    <AdminShell refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={T.navy} />}>
      <Text style={s.h1}>Users.</Text>
      <Text style={s.subtitle}>Manage roles and access. Be careful with admin changes.</Text>

      <View style={s.searchRow}>
        <View style={s.searchInputWrap}>
          <Ionicons name="search" size={14} color={T.ink400} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search name or email…"
            placeholderTextColor={T.ink400}
            style={s.searchInput}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            onSubmitEditing={load}
            testID="users-search-input"
          />
        </View>
        <TouchableOpacity onPress={load} style={s.btnPrimary} testID="users-search-btn">
          <Text style={s.btnPrimaryText}>Search</Text>
        </TouchableOpacity>
      </View>

      {err ? (
        <View style={s.errBox}>
          <Ionicons name="alert-circle" size={16} color={T.rose700} />
          <Text style={s.errText}>{err}</Text>
        </View>
      ) : null}

      <View style={s.tableCard}>
        {loading ? (
          <View style={{ padding: 30, alignItems: "center" }}><ActivityIndicator color={T.navy} /></View>
        ) : users.length === 0 ? (
          <Text style={s.empty}>No users found.</Text>
        ) : users.map((u) => (
          <View key={u.id} style={s.userRow} testID={`user-${u.id}`}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.uName}>{u.name || "—"}</Text>
              <Text style={s.uEmail}>{u.email}</Text>
              <View style={s.uMetaRow}>
                {u.phone ? <Text style={s.uMeta}>{u.phone}</Text> : null}
                {u.created_at ? <Text style={s.uMeta}>· Joined {new Date(u.created_at).toLocaleDateString()}</Text> : null}
              </View>
            </View>
            <View style={{ alignItems: "flex-end", gap: 8 }}>
              <View style={[s.rolePill, u.role === "admin" ? { backgroundColor: T.navy } : { backgroundColor: T.ink100 }]}>
                <Text style={{ color: u.role === "admin" ? "#fff" : T.ink700, fontSize: 9, fontWeight: "900", letterSpacing: 1 }}>{u.role.toUpperCase()}</Text>
              </View>
              <View style={{ flexDirection: "row", gap: 6 }}>
                <TouchableOpacity
                  onPress={() => toggleRole(u)}
                  disabled={busyId === u.id || u.id === me?.id}
                  style={[s.actionBtn, (busyId === u.id || u.id === me?.id) && { opacity: 0.3 }]}
                  testID={`user-toggle-${u.id}`}
                >
                  <Ionicons name={u.role === "admin" ? "shield-outline" : "shield-checkmark"} size={12} color={T.navy} />
                  <Text style={s.actionBtnText}>{u.role === "admin" ? "Demote" : "Promote"}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => remove(u)}
                  disabled={busyId === u.id || u.id === me?.id}
                  style={[s.actionBtnDanger, (busyId === u.id || u.id === me?.id) && { opacity: 0.3 }]}
                  testID={`user-delete-${u.id}`}
                >
                  <Ionicons name="trash-outline" size={12} color={T.rose600} />
                </TouchableOpacity>
              </View>
            </View>
          </View>
        ))}
      </View>
    </AdminShell>
  );
}

const s = StyleSheet.create({
  h1: { color: T.navy, fontSize: 30, fontWeight: "900", letterSpacing: -0.8 },
  subtitle: { color: T.ink500, fontSize: 12, marginTop: 4 },

  searchRow: { flexDirection: "row", gap: 8, marginTop: 18 },
  searchInputWrap: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, backgroundColor: "#fff", borderWidth: 1, borderColor: T.ink200 },
  searchInput: { flex: 1, color: T.navy, fontSize: 14, paddingVertical: 0, fontWeight: "600" },
  btnPrimary: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 100, backgroundColor: T.navy, justifyContent: "center" },
  btnPrimaryText: { color: "#fff", fontSize: 13, fontWeight: "900" },

  errBox: { flexDirection: "row", gap: 8, padding: 12, borderRadius: 12, backgroundColor: T.rose50, borderWidth: 1, borderColor: T.rose200, marginTop: 14 },
  errText: { flex: 1, color: T.rose700, fontSize: 12, fontWeight: "700" },

  tableCard: { marginTop: 18, backgroundColor: "#fff", borderRadius: 16, borderWidth: 1, borderColor: T.ink200, overflow: "hidden" },
  empty: { padding: 30, textAlign: "center", color: T.ink500, fontSize: 12 },

  userRow: { flexDirection: "row", gap: 12, padding: 14, borderTopWidth: 1, borderTopColor: T.ink200 },
  uName: { color: T.navy, fontSize: 13, fontWeight: "900" },
  uEmail: { color: T.ink500, fontSize: 11 },
  uMetaRow: { flexDirection: "row", gap: 4, flexWrap: "wrap" },
  uMeta: { color: T.ink500, fontSize: 10 },

  rolePill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 100 },
  actionBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  actionBtnText: { color: T.navy, fontSize: 11, fontWeight: "800" },
  actionBtnDanger: { width: 30, height: 30, borderRadius: 8, justifyContent: "center", alignItems: "center", backgroundColor: T.rose50 },
});

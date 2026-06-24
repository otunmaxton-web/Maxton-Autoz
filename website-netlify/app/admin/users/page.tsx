"use client";
import { useCallback, useEffect, useState } from "react";
import { Search, Trash2, AlertCircle, ShieldCheck, ShieldOff } from "lucide-react";
import AdminShell from "@/components/admin/AdminShell";
import { useAuth } from "@/lib/authContext";

type User = { id: string; email: string; name: string; phone: string; role: "user" | "admin"; created_at: string };

export default function AdminUsersPage() {
  return <AdminShell><Inner /></AdminShell>;
}

function Inner() {
  const { fetchAuthed, isAuthenticated, user: me } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [busyId, setBusyId] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setErr("");
    try {
      const url = q.trim() ? `/api/admin/users?q=${encodeURIComponent(q.trim())}` : "/api/admin/users";
      const res = await fetchAuthed(url);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) setErr(String(data.error || "failed_to_load"));
      else setUsers(data.users || []);
    } catch { setErr("Network error."); }
    finally { setLoading(false); }
  }, [fetchAuthed, q]);

  useEffect(() => { if (isAuthenticated) load(); }, [isAuthenticated, load]);

  async function toggleRole(u: User) {
    const next = u.role === "admin" ? "user" : "admin";
    if (!confirm(`Change ${u.email} to ${next}?`)) return;
    setBusyId(u.id);
    try {
      const res = await fetchAuthed(`/api/admin/users?id=${u.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) setErr(String(data.error || "failed_to_update"));
      else await load();
    } catch { setErr("Network error."); }
    finally { setBusyId(""); }
  }

  async function remove(u: User) {
    if (!confirm(`Permanently delete ${u.email}?`)) return;
    setBusyId(u.id);
    try {
      const res = await fetchAuthed(`/api/admin/users?id=${u.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) setErr(String(data.error || "failed_to_delete"));
      else await load();
    } catch { setErr("Network error."); }
    finally { setBusyId(""); }
  }

  return (
    <div>
      <h1 className="h2 text-navy">Users.</h1>
      <p className="mt-2 text-sm text-ink-500">Manage roles and access. Be careful with admin changes.</p>

      <div className="mt-6 flex gap-2">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && load()}
            placeholder="Search name or email…"
            className="w-full rounded-xl bg-white border border-ink-200 pl-10 pr-4 py-2.5 text-sm font-medium text-navy outline-none focus:border-navy" />
        </div>
        <button onClick={load} className="btn-primary">Search</button>
      </div>

      {err && (
        <div className="mt-4 flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
          <AlertCircle size={16} className="shrink-0 mt-0.5" /><span>{err}</span>
        </div>
      )}

      <div className="mt-6 card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-ink-50 text-ink-500 text-[11px] font-bold uppercase tracking-[0.14em]">
              <tr>
                <th className="text-left px-4 py-3">User</th>
                <th className="text-left px-4 py-3">Phone</th>
                <th className="text-left px-4 py-3">Role</th>
                <th className="text-left px-4 py-3">Joined</th>
                <th className="text-right px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="px-4 py-6 text-ink-500">Loading…</td></tr>
              ) : users.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-6 text-ink-500 text-center">No users found.</td></tr>
              ) : users.map((u) => (
                <tr key={u.id} className="border-t border-ink-200">
                  <td className="px-4 py-3">
                    <div className="font-bold text-navy">{u.name}</div>
                    <div className="text-xs text-ink-500">{u.email}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-500">{u.phone || "—"}</td>
                  <td className="px-4 py-3">
                    <span className={`text-[10px] font-black uppercase tracking-[0.14em] px-2 py-0.5 rounded-full ${u.role === "admin" ? "bg-navy text-white" : "bg-ink-100 text-ink-700"}`}>{u.role}</span>
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-500">{u.created_at ? new Date(u.created_at).toLocaleDateString() : "—"}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <button onClick={() => toggleRole(u)} disabled={busyId === u.id || u.id === me?.id}
                        title={u.id === me?.id ? "You can’t demote yourself" : (u.role === "admin" ? "Demote to user" : "Promote to admin")}
                        className="h-8 px-2.5 inline-flex items-center gap-1 rounded-lg text-xs font-bold text-navy hover:bg-ink-100 disabled:opacity-30">
                        {u.role === "admin" ? <><ShieldOff size={12} /> Demote</> : <><ShieldCheck size={12} /> Promote</>}
                      </button>
                      <button onClick={() => remove(u)} disabled={busyId === u.id || u.id === me?.id} aria-label="Delete"
                        className="h-8 w-8 grid place-items-center rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-30"><Trash2 size={14} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

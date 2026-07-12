"use client";
/** Admin system logs — action audit trail + admin sign-ins. */
import { useCallback, useEffect, useState } from "react";
import { Loader2, Search, AlertCircle, ScrollText, ShieldCheck } from "lucide-react";
import AdminShell from "@/components/admin/AdminShell";
import { useAuth } from "@/lib/authContext";

type AuditEntry = {
  id: number; admin_user_id: number; admin_email: string; action: string;
  target_id: string | null; meta: Record<string, unknown>; ip: string; user_agent: string; at: string;
};
type Login = { id: string; email: string; name: string; ip: string; user_agent: string; at: string };

export default function AdminLogsPage() { return <AdminShell><Inner /></AdminShell>; }

function Inner() {
  const { fetchAuthed, isAuthenticated } = useAuth();
  const [tab, setTab] = useState<"actions" | "signins">("actions");
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [logins, setLogins] = useState<Login[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      if (tab === "actions") {
        const params = new URLSearchParams({ limit: "200" });
        if (q.trim()) params.set("q", q.trim());
        const res = await fetchAuthed(`/api/admin/audit-log?${params.toString()}`);
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        setEntries(data.entries || []);
      } else {
        const res = await fetchAuthed("/api/admin/logins?limit=200");
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        setLogins(data.logins || []);
      }
    } catch (e: any) { setError(e?.message || "Failed to load"); }
    finally { setLoading(false); }
  }, [fetchAuthed, tab, q]);

  useEffect(() => { if (isAuthenticated) load(); }, [isAuthenticated, load]);

  return (
    <>
      <div>
        <h1 className="h2 mt-2 text-navy">System logs.</h1>
        <p className="mt-2 text-sm text-ink-500">Append-only forensic trail — every admin action and sign-in is recorded automatically.</p>
      </div>

      <div className="mt-8 flex flex-wrap gap-3 items-center">
        <button onClick={() => setTab("actions")} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-[0.12em] transition ${tab === "actions" ? "bg-navy text-white" : "bg-white text-navy border border-ink-200 hover:bg-ink-50"}`}>
          <ScrollText size={12} /> Admin actions
        </button>
        <button onClick={() => setTab("signins")} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-[0.12em] transition ${tab === "signins" ? "bg-navy text-white" : "bg-white text-navy border border-ink-200 hover:bg-ink-50"}`}>
          <ShieldCheck size={12} /> Sign-ins
        </button>
        {tab === "actions" && (
          <div className="relative ml-auto">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") load(); }} placeholder="Search action, admin or target…" className="pl-9 pr-3 py-2 rounded-full border border-ink-200 bg-white text-sm w-64 focus:outline-none focus:ring-2 focus:ring-navy/20" />
          </div>
        )}
      </div>

      {error && (
        <div className="mt-4 flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
          <AlertCircle size={16} className="shrink-0 mt-0.5" /><span>{error}</span>
        </div>
      )}

      <div className="mt-6 card overflow-hidden">
        <div className="overflow-x-auto">
          {tab === "actions" ? (
            <table className="w-full text-sm min-w-[760px]">
              <thead className="bg-ink-50 text-ink-500 text-[11px] font-bold uppercase tracking-[0.14em]">
                <tr>
                  <th className="text-left px-4 py-3">Action</th>
                  <th className="text-left px-4 py-3">Admin</th>
                  <th className="text-left px-4 py-3">Target</th>
                  <th className="text-left px-4 py-3">IP</th>
                  <th className="text-right px-4 py-3">When</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={5} className="px-4 py-8 text-ink-500"><Loader2 size={16} className="animate-spin inline" /> Loading…</td></tr>
                ) : entries.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-8 text-ink-500 text-center text-xs">No admin actions recorded yet.</td></tr>
                ) : entries.map((e) => (
                  <tr key={e.id} className="border-t border-ink-200">
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs font-bold text-navy">{e.action}</span>
                      {Object.keys(e.meta || {}).length > 0 && (
                        <div className="text-[10px] text-ink-400 mt-0.5 max-w-[240px] truncate" title={JSON.stringify(e.meta)}>{JSON.stringify(e.meta)}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-700">{e.admin_email}</td>
                    <td className="px-4 py-3 text-xs font-mono text-ink-500">{e.target_id || "—"}</td>
                    <td className="px-4 py-3 text-xs font-mono text-ink-500">{e.ip || "—"}</td>
                    <td className="px-4 py-3 text-right text-xs text-ink-500">{new Date(e.at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-sm min-w-[640px]">
              <thead className="bg-ink-50 text-ink-500 text-[11px] font-bold uppercase tracking-[0.14em]">
                <tr>
                  <th className="text-left px-4 py-3">Admin</th>
                  <th className="text-left px-4 py-3">IP</th>
                  <th className="text-left px-4 py-3">User agent</th>
                  <th className="text-right px-4 py-3">When</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={4} className="px-4 py-8 text-ink-500"><Loader2 size={16} className="animate-spin inline" /> Loading…</td></tr>
                ) : logins.length === 0 ? (
                  <tr><td colSpan={4} className="px-4 py-8 text-ink-500 text-center text-xs">No sign-ins recorded yet.</td></tr>
                ) : logins.map((l) => (
                  <tr key={l.id} className="border-t border-ink-200">
                    <td className="px-4 py-3">
                      <div className="font-bold text-navy">{l.name}</div>
                      <div className="text-xs text-ink-500">{l.email}</div>
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-ink-500">{l.ip || "—"}</td>
                    <td className="px-4 py-3 text-xs text-ink-500 truncate max-w-[280px]" title={l.user_agent}>{l.user_agent || "—"}</td>
                    <td className="px-4 py-3 text-right text-xs text-ink-500">{new Date(l.at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}

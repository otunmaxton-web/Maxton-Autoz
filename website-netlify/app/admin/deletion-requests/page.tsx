"use client";
/**
 * Admin queue for account-deletion requests. Mirrors the pattern used by
 * /app/admin/bookings/page.tsx.
 */
import { useCallback, useEffect, useState } from "react";
import { Loader2, Search, ShieldCheck, X, Check } from "lucide-react";
import AdminShell from "@/components/admin/AdminShell";
import { useAuth } from "@/lib/authContext";

type DelReq = {
  id: number;
  user_id: number | null;
  name: string;
  email: string;
  phone: string;
  reason: string;
  status: "pending" | "approved" | "rejected" | "completed";
  admin_note: string;
  resolved_by_user_id: number | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
  updated_at: string;
};

const STATUSES = ["pending", "completed", "rejected"] as const;

export default function AdminDeletionRequestsPage() {
  return <AdminShell><Inner /></AdminShell>;
}

function Inner() {
  const { fetchAuthed, isAuthenticated } = useAuth();
  const [rows, setRows] = useState<DelReq[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [status, setStatus] = useState<string>("pending");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      if (q.trim()) params.set("q", q.trim());
      const res = await fetchAuthed(`/api/admin/deletion-requests?${params.toString()}`);
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setRows(data.requests || []);
      const c: Record<string, number> = {};
      (data.counts || []).forEach((r: { status: string; count: number }) => { c[r.status] = r.count; });
      setCounts(c);
    } catch (e: any) {
      setError(e?.message || "Failed to load requests");
    } finally {
      setLoading(false);
    }
  }, [fetchAuthed, status, q]);

  useEffect(() => {
    if (isAuthenticated) load();
  }, [isAuthenticated, load]);

  async function act(id: number, action: "approve" | "reject", note?: string) {
    setActing(id);
    setError(null);
    try {
      const res = await fetchAuthed(`/api/admin/deletion-requests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action, admin_note: note || "" }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      await load();
    } catch (e: any) {
      setError(e?.message || "Failed");
    } finally {
      setActing(null);
    }
  }

  return (
    <>
      <div>
        <h1 className="h2 mt-2 text-navy">Deletion requests.</h1>
        <p className="mt-2 text-sm text-ink-500">Review, approve or reject user-filed account deletion requests. Approving triggers the full delete pipeline.</p>
      </div>

      {/* Status tabs + search */}
      <div className="mt-8 flex flex-wrap gap-3 items-center">
        {STATUSES.map((s) => (
          <button
            key={s}
            onClick={() => setStatus(s)}
            className={`px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-[0.12em] transition ${
              status === s ? "bg-navy text-white" : "bg-white text-navy border border-ink-200 hover:bg-ink-50"
            }`}
          >
            {s} {typeof counts[s] === "number" ? <span className="ml-1 opacity-70">{counts[s]}</span> : null}
          </button>
        ))}

        <div className="relative ml-auto">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") load(); }}
            placeholder="Search email or name…"
            className="pl-9 pr-3 py-2 rounded-full border border-ink-200 bg-white text-sm w-64 focus:outline-none focus:ring-2 focus:ring-navy/20"
          />
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</div>
      )}

      <div className="mt-6 space-y-3">
        {loading ? (
          <div className="card p-6"><Loader2 size={18} className="animate-spin" /></div>
        ) : rows.length === 0 ? (
          <div className="card p-8 text-center">
            <ShieldCheck size={32} className="text-ink-400 inline-block" />
            <p className="mt-3 text-sm text-ink-500">No {status} requests.</p>
          </div>
        ) : (
          rows.map((r) => (
            <div key={r.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-[11px] font-bold text-ink-500">DEL-{r.id}</span>
                    <StatusPill status={r.status} />
                    {r.user_id != null && (
                      <span className="text-[11px] font-bold uppercase tracking-[0.1em] bg-navy/10 text-navy px-2 py-0.5 rounded">user #{r.user_id}</span>
                    )}
                  </div>
                  <div className="mt-2 font-display text-lg font-black text-navy">{r.name}</div>
                  <div className="mt-1 text-sm text-ink-700">{r.email}{r.phone ? ` · ${r.phone}` : ""}</div>
                  {r.reason && <p className="mt-3 text-sm text-ink-700 whitespace-pre-wrap">“{r.reason}”</p>}
                  {r.admin_note && <p className="mt-2 text-xs text-ink-500 italic">Admin note: {r.admin_note}</p>}
                  <p className="mt-3 text-[11px] text-ink-500">Filed {new Date(r.created_at).toLocaleString()}</p>
                </div>

                {r.status === "pending" && (
                  <div className="flex gap-2 shrink-0">
                    <button
                      disabled={acting === r.id}
                      onClick={() => {
                        const note = window.prompt("Reject reason (shared with user):", "");
                        if (note === null) return;
                        act(r.id, "reject", note);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-ink-200 bg-white text-navy px-3 py-1.5 text-xs font-bold hover:bg-ink-50 disabled:opacity-60"
                    >
                      <X size={12} /> Reject
                    </button>
                    <button
                      disabled={acting === r.id}
                      onClick={() => {
                        if (!window.confirm(`Permanently delete ${r.email}? This cannot be undone.`)) return;
                        act(r.id, "approve");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 text-xs font-bold disabled:opacity-60"
                    >
                      {acting === r.id ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Approve & delete
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </>
  );
}

function StatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: "bg-amber-100 text-amber-800",
    approved: "bg-sky-100 text-sky-800",
    rejected: "bg-rose-100 text-rose-800",
    completed: "bg-emerald-100 text-emerald-700",
  };
  return (
    <span className={`text-[10px] font-bold uppercase tracking-[0.1em] px-2 py-0.5 rounded ${styles[status] || "bg-ink-100 text-ink-700"}`}>
      {status}
    </span>
  );
}

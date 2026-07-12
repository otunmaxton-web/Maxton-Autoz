"use client";
/** Admin jobs board — every dispatched job with booking + mechanic context. */
import { useCallback, useEffect, useState } from "react";
import { Loader2, Search, Briefcase, AlertCircle } from "lucide-react";
import AdminShell from "@/components/admin/AdminShell";
import { useAuth } from "@/lib/authContext";

type Job = {
  id: string; booking_id: string; mechanic_id: string; status: string;
  offered_at: string | null; accepted_at: string | null; started_at: string | null;
  completed_at: string | null; cancelled_at: string | null; cancel_reason: string | null;
  price_paid_kobo: number | null; notes: string;
  booking_ref: string | null; service: string; customer_name: string; customer_email: string;
  location: string; mechanic_name: string; mechanic_email: string;
};

const STATUSES = ["", "offered", "accepted", "en_route", "started", "completed", "declined", "cancelled"] as const;
const PILL: Record<string, string> = {
  offered: "bg-amber-100 text-amber-800",
  accepted: "bg-sky-100 text-sky-800",
  en_route: "bg-violet-100 text-violet-800",
  started: "bg-indigo-100 text-indigo-800",
  completed: "bg-emerald-100 text-emerald-800",
  declined: "bg-rose-100 text-rose-800",
  cancelled: "bg-red-100 text-red-800",
};

const kobo = (n: number | null) => (n == null ? "—" : `₦${(Number(n) / 100).toLocaleString()}`);
const titleize = (s: string) => (s || "").replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export default function AdminJobsPage() { return <AdminShell><Inner /></AdminShell>; }

function Inner() {
  const { fetchAuthed, isAuthenticated } = useAuth();
  const [rows, setRows] = useState<Job[]>([]);
  const [status, setStatus] = useState<string>("");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      const res = await fetchAuthed(`/api/admin/jobs?${params.toString()}`);
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setRows(data.jobs || []);
    } catch (e: any) { setError(e?.message || "Failed to load"); }
    finally { setLoading(false); }
  }, [fetchAuthed, status]);

  useEffect(() => { if (isAuthenticated) load(); }, [isAuthenticated, load]);

  const needle = q.trim().toLowerCase();
  const filtered = needle
    ? rows.filter((j) =>
        [j.customer_name, j.customer_email, j.mechanic_name, j.mechanic_email, j.service, j.booking_ref, j.location]
          .some((v) => (v || "").toLowerCase().includes(needle)))
    : rows;

  return (
    <>
      <div>
        <h1 className="h2 mt-2 text-navy">Jobs.</h1>
        <p className="mt-2 text-sm text-ink-500">Every dispatched job across the platform — offered, in-progress and completed.</p>
      </div>

      <div className="mt-8 flex flex-wrap gap-3 items-center">
        {STATUSES.map((st) => (
          <button key={st || "all"} onClick={() => setStatus(st)} className={`px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-[0.12em] transition ${status === st ? "bg-navy text-white" : "bg-white text-navy border border-ink-200 hover:bg-ink-50"}`}>
            {st ? st.replace("_", " ") : "all"}
          </button>
        ))}
        <div className="relative ml-auto">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter customer, pro, service…" className="pl-9 pr-3 py-2 rounded-full border border-ink-200 bg-white text-sm w-64 focus:outline-none focus:ring-2 focus:ring-navy/20" />
        </div>
      </div>

      {error && (
        <div className="mt-4 flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
          <AlertCircle size={16} className="shrink-0 mt-0.5" /><span>{error}</span>
        </div>
      )}

      <div className="mt-6 card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[840px]">
            <thead className="bg-ink-50 text-ink-500 text-[11px] font-bold uppercase tracking-[0.14em]">
              <tr>
                <th className="text-left px-4 py-3">Job</th>
                <th className="text-left px-4 py-3">Service / customer</th>
                <th className="text-left px-4 py-3">Professional</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-right px-4 py-3">Price</th>
                <th className="text-right px-4 py-3">Offered</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-8 text-ink-500"><Loader2 size={16} className="animate-spin inline" /> Loading…</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-8 text-ink-500 text-center"><Briefcase size={24} className="inline text-ink-400" /><div className="mt-2 text-xs">No jobs found.</div></td></tr>
              ) : filtered.map((j) => (
                <tr key={j.id} className="border-t border-ink-200 align-top">
                  <td className="px-4 py-3">
                    <div className="font-mono text-[11px] font-bold text-ink-500">JOB-{j.id}</div>
                    {j.booking_ref && <div className="text-[10px] text-ink-400 mt-0.5">{j.booking_ref}</div>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-bold text-navy">{titleize(j.service) || "—"}</div>
                    <div className="text-xs text-ink-500">{j.customer_name || "—"}{j.customer_email ? ` · ${j.customer_email}` : ""}</div>
                    {j.location && <div className="text-[11px] text-ink-400 mt-0.5 truncate max-w-[240px]" title={j.location}>{j.location}</div>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-bold text-navy">{j.mechanic_name || `PRO-${j.mechanic_id}`}</div>
                    <div className="text-xs text-ink-500">{j.mechanic_email || "—"}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-[10px] font-bold uppercase tracking-[0.1em] px-2 py-0.5 rounded ${PILL[j.status] || "bg-ink-100 text-ink-700"}`}>{j.status.replace("_", " ")}</span>
                    {j.cancel_reason && <div className="text-[10px] text-ink-400 mt-1 max-w-[160px] truncate" title={j.cancel_reason}>{j.cancel_reason}</div>}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-navy tabular-nums">{kobo(j.price_paid_kobo)}</td>
                  <td className="px-4 py-3 text-right text-xs text-ink-500">{j.offered_at ? new Date(j.offered_at).toLocaleString() : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

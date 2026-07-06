"use client";
/** Admin withdrawals queue (Phase 4). */
import { useCallback, useEffect, useState } from "react";
import { Loader2, Search, ShieldCheck, X, Check, DollarSign } from "lucide-react";
import AdminShell from "@/components/admin/AdminShell";
import { useAuth } from "@/lib/authContext";

type WD = {
  id: number; mechanic_id: number;
  amount_kobo: number; fee_kobo: number; method: string;
  bank_name: string; account_number: string; account_name: string;
  status: string; admin_note: string;
  created_at: string; resolved_at: string | null;
  pro_email: string | null; pro_name: string | null;
};

const STATUSES = ["pending", "approved", "paid", "rejected"] as const;

function kobo(n: number): string {
  return `₦${(Number(n || 0) / 100).toLocaleString("en-NG", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export default function AdminWithdrawalsPage() { return <AdminShell><Inner /></AdminShell>; }

function Inner() {
  const { fetchAuthed, isAuthenticated } = useAuth();
  const [rows, setRows] = useState<WD[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [status, setStatus] = useState<string>("pending");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      if (q.trim()) params.set("q", q.trim());
      const res = await fetchAuthed(`/api/admin/withdrawals?${params.toString()}`);
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setRows(data.withdrawals || []);
      const c: Record<string, number> = {};
      (data.counts || []).forEach((r: any) => { c[r.status] = r.count; });
      setCounts(c);
    } catch (e: any) { setError(e?.message || "Failed to load"); }
    finally { setLoading(false); }
  }, [fetchAuthed, status, q]);

  useEffect(() => { if (isAuthenticated) load(); }, [isAuthenticated, load]);

  async function act(id: number, action: "approve" | "mark_paid" | "reject", note?: string) {
    setActing(id); setError(null);
    try {
      const res = await fetchAuthed(`/api/admin/withdrawals`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action, note: note || "" }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      await load();
    } catch (e: any) { setError(e?.message || "Failed"); }
    finally { setActing(null); }
  }

  return (
    <>
      <div>
        <h1 className="h2 mt-2 text-navy">Payouts & withdrawals.</h1>
        <p className="mt-2 text-sm text-ink-500">Manual bank-transfer flow. Once a request is <b>approved</b>, execute the bank transfer to the account below, then click <b>Mark paid</b>. Rejections auto-refund the pro&apos;s available balance.</p>
      </div>

      <div className="mt-8 flex flex-wrap gap-3 items-center">
        {STATUSES.map(st => (
          <button key={st} onClick={() => setStatus(st)} className={`px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-[0.12em] transition ${status === st ? "bg-navy text-white" : "bg-white text-navy border border-ink-200 hover:bg-ink-50"}`}>
            {st} {typeof counts[st] === "number" ? <span className="ml-1 opacity-70">{counts[st]}</span> : null}
          </button>
        ))}
        <div className="relative ml-auto">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") load(); }} placeholder="Search email or account…" className="pl-9 pr-3 py-2 rounded-full border border-ink-200 bg-white text-sm w-64 focus:outline-none focus:ring-2 focus:ring-navy/20" />
        </div>
      </div>

      {error && <div className="mt-4 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</div>}

      <div className="mt-6 space-y-3">
        {loading ? (
          <div className="card p-6"><Loader2 size={18} className="animate-spin" /></div>
        ) : rows.length === 0 ? (
          <div className="card p-8 text-center"><ShieldCheck size={32} className="text-ink-400 inline-block" /><p className="mt-3 text-sm text-ink-500">No {status} withdrawals.</p></div>
        ) : rows.map(w => (
          <div key={w.id} className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-[11px] font-bold text-ink-500">WD-{w.id}</span>
                  <Pill status={w.status} />
                  <span className="text-[10px] font-bold uppercase tracking-[0.1em] bg-navy/10 text-navy px-2 py-0.5 rounded">{w.method.replace("_", " ")}</span>
                </div>
                <div className="mt-2 font-display text-2xl font-black text-navy flex items-center gap-2"><DollarSign size={20} />{kobo(w.amount_kobo)}</div>
                <div className="text-[11px] text-ink-500">Fee: {kobo(w.fee_kobo)} · Debited from pro: {kobo(w.amount_kobo + w.fee_kobo)}</div>
                <div className="mt-3 text-sm text-ink-700">{w.pro_name || "(no name)"} · {w.pro_email}</div>
                <div className="mt-2 rounded-xl bg-ink-50 border border-ink-200 p-3 text-xs font-mono">
                  <div><b>Bank:</b> {w.bank_name}</div>
                  <div><b>Account #:</b> {w.account_number}</div>
                  <div><b>Account name:</b> {w.account_name}</div>
                </div>
                {w.admin_note && <p className="mt-2 text-[11px] text-ink-500 italic">Note: {w.admin_note}</p>}
                <p className="mt-2 text-[11px] text-ink-500">Requested {new Date(w.created_at).toLocaleString()}</p>
              </div>

              <div className="flex flex-col gap-2 shrink-0">
                {w.status === "pending" && (
                  <>
                    <button disabled={acting === w.id} onClick={() => act(w.id, "approve")} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-bold disabled:opacity-60"><Check size={12}/> Approve</button>
                    <button disabled={acting === w.id} onClick={() => { const n = window.prompt("Reject reason:", "") || ""; if (!n) return; act(w.id, "reject", n); }} className="inline-flex items-center gap-1.5 rounded-full border border-ink-200 bg-white text-navy px-4 py-2 text-xs font-bold hover:bg-ink-50 disabled:opacity-60"><X size={12}/> Reject & refund</button>
                  </>
                )}
                {w.status === "approved" && (
                  <button disabled={acting === w.id} onClick={() => { if (!window.confirm(`Have you completed the bank transfer of ${kobo(w.amount_kobo)} to ${w.account_number}?`)) return; act(w.id, "mark_paid"); }} className="inline-flex items-center gap-1.5 rounded-full bg-navy hover:bg-navy/90 text-white px-4 py-2 text-xs font-bold disabled:opacity-60">Mark paid</button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function Pill({ status }: { status: string }) {
  const s: Record<string, string> = {
    pending: "bg-amber-100 text-amber-800",
    approved: "bg-sky-100 text-sky-800",
    paid: "bg-emerald-100 text-emerald-800",
    rejected: "bg-rose-100 text-rose-800",
  };
  return <span className={`text-[10px] font-bold uppercase tracking-[0.1em] px-2 py-0.5 rounded ${s[status] || "bg-ink-100 text-ink-700"}`}>{status}</span>;
}

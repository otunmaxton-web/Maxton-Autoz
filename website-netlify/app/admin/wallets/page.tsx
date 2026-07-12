"use client";
/** Admin wallets — pro balances with expandable transaction ledger. */
import { useCallback, useEffect, useState } from "react";
import { Loader2, Search, Wallet, AlertCircle, ChevronDown, ChevronUp } from "lucide-react";
import AdminShell from "@/components/admin/AdminShell";
import { useAuth } from "@/lib/authContext";

type WalletRow = {
  id: number; mechanic_id: number;
  available_kobo: number; pending_kobo: number; lifetime_kobo: number; tips_kobo: number;
  updated_at: string; mechanic_status: string; pro_name: string; pro_email: string;
};
type Txn = { id: number; job_id: number | null; type: string; amount_kobo: number; description: string; created_at: string };

const kobo = (n: number) => `₦${(Number(n || 0) / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;
const TXN_PILL: Record<string, string> = {
  payout: "bg-emerald-100 text-emerald-800",
  tip: "bg-violet-100 text-violet-800",
  bonus: "bg-sky-100 text-sky-800",
  adjustment: "bg-amber-100 text-amber-800",
  withdrawal: "bg-rose-100 text-rose-800",
  reversal: "bg-ink-100 text-ink-700",
};

export default function AdminWalletsPage() { return <AdminShell><Inner /></AdminShell>; }

function Inner() {
  const { fetchAuthed, isAuthenticated } = useAuth();
  const [rows, setRows] = useState<WalletRow[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [ledger, setLedger] = useState<Record<number, Txn[]>>({});
  const [ledgerLoading, setLedgerLoading] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      const res = await fetchAuthed(`/api/admin/wallets?${params.toString()}`);
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setRows(data.wallets || []);
    } catch (e: any) { setError(e?.message || "Failed to load"); }
    finally { setLoading(false); }
  }, [fetchAuthed, q]);

  useEffect(() => { if (isAuthenticated) load(); }, [isAuthenticated, load]);

  async function toggleLedger(mechanicId: number) {
    if (expanded === mechanicId) { setExpanded(null); return; }
    setExpanded(mechanicId);
    if (ledger[mechanicId]) return;
    setLedgerLoading(mechanicId);
    try {
      const res = await fetchAuthed(`/api/admin/wallets?mechanic_id=${mechanicId}`);
      const data = await res.json();
      if (res.ok && data.ok) setLedger((m) => ({ ...m, [mechanicId]: data.transactions || [] }));
    } finally { setLedgerLoading(null); }
  }

  const totals = rows.reduce(
    (a, w) => ({ available: a.available + w.available_kobo, pending: a.pending + w.pending_kobo, lifetime: a.lifetime + w.lifetime_kobo }),
    { available: 0, pending: 0, lifetime: 0 },
  );

  return (
    <>
      <div>
        <h1 className="h2 mt-2 text-navy">Pro wallets.</h1>
        <p className="mt-2 text-sm text-ink-500">Balances are written only through the immutable transaction ledger. Click a row to inspect its history.</p>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <SummaryCard title="Available (all pros)" value={kobo(totals.available)} />
        <SummaryCard title="In escrow" value={kobo(totals.pending)} />
        <SummaryCard title="Lifetime earned" value={kobo(totals.lifetime)} />
      </div>

      <div className="mt-6 flex gap-2">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && load()} placeholder="Search pro name or email…" className="w-full rounded-xl bg-white border border-ink-200 pl-10 pr-4 py-2.5 text-sm font-medium text-navy outline-none focus:border-navy" />
        </div>
        <button onClick={load} className="btn-primary">Search</button>
      </div>

      {error && (
        <div className="mt-4 flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
          <AlertCircle size={16} className="shrink-0 mt-0.5" /><span>{error}</span>
        </div>
      )}

      <div className="mt-6 card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[760px]">
            <thead className="bg-ink-50 text-ink-500 text-[11px] font-bold uppercase tracking-[0.14em]">
              <tr>
                <th className="text-left px-4 py-3">Professional</th>
                <th className="text-right px-4 py-3">Available</th>
                <th className="text-right px-4 py-3">Escrow</th>
                <th className="text-right px-4 py-3">Lifetime</th>
                <th className="text-right px-4 py-3">Tips</th>
                <th className="text-right px-4 py-3">Ledger</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-8 text-ink-500"><Loader2 size={16} className="animate-spin inline" /> Loading…</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-8 text-ink-500 text-center"><Wallet size={24} className="inline text-ink-400" /><div className="mt-2 text-xs">No wallets yet — wallets are created when a pro completes their first job.</div></td></tr>
              ) : rows.map((w) => (
                <WalletRowView key={w.id} w={w} isOpen={expanded === w.mechanic_id}
                  txns={ledger[w.mechanic_id]} loadingLedger={ledgerLoading === w.mechanic_id}
                  onToggle={() => toggleLedger(w.mechanic_id)} />
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function WalletRowView({ w, isOpen, txns, loadingLedger, onToggle }: {
  w: WalletRow; isOpen: boolean; txns?: Txn[]; loadingLedger: boolean; onToggle: () => void;
}) {
  return (
    <>
      <tr className="border-t border-ink-200 cursor-pointer hover:bg-ink-50/50" onClick={onToggle}>
        <td className="px-4 py-3">
          <div className="font-bold text-navy">{w.pro_name || `PRO-${w.mechanic_id}`}</div>
          <div className="text-xs text-ink-500">{w.pro_email || "—"} · <span className="uppercase text-[10px] font-bold">{w.mechanic_status}</span></div>
        </td>
        <td className="px-4 py-3 text-right font-bold text-navy tabular-nums">{kobo(w.available_kobo)}</td>
        <td className="px-4 py-3 text-right text-ink-700 tabular-nums">{kobo(w.pending_kobo)}</td>
        <td className="px-4 py-3 text-right text-ink-700 tabular-nums">{kobo(w.lifetime_kobo)}</td>
        <td className="px-4 py-3 text-right text-ink-700 tabular-nums">{kobo(w.tips_kobo)}</td>
        <td className="px-4 py-3 text-right">{isOpen ? <ChevronUp size={14} className="inline text-navy" /> : <ChevronDown size={14} className="inline text-ink-400" />}</td>
      </tr>
      {isOpen && (
        <tr className="border-t border-ink-100 bg-ink-50/60">
          <td colSpan={6} className="px-4 py-4">
            {loadingLedger ? (
              <div className="text-xs text-ink-500"><Loader2 size={12} className="animate-spin inline" /> Loading ledger…</div>
            ) : !txns || txns.length === 0 ? (
              <p className="text-xs text-ink-500">No transactions recorded.</p>
            ) : (
              <table className="w-full text-xs">
                <thead className="text-ink-500 text-[10px] font-bold uppercase tracking-[0.14em]">
                  <tr><th className="text-left pb-2">Type</th><th className="text-left pb-2">Description</th><th className="text-right pb-2">Amount</th><th className="text-right pb-2">When</th></tr>
                </thead>
                <tbody>
                  {txns.map((t) => (
                    <tr key={t.id} className="border-t border-ink-100">
                      <td className="py-2"><span className={`text-[10px] font-bold uppercase tracking-[0.1em] px-2 py-0.5 rounded ${TXN_PILL[t.type] || "bg-ink-100 text-ink-700"}`}>{t.type}</span></td>
                      <td className="py-2 text-ink-700">{t.description || "—"}{t.job_id ? ` (JOB-${t.job_id})` : ""}</td>
                      <td className={`py-2 text-right font-bold tabular-nums ${t.amount_kobo < 0 ? "text-rose-600" : "text-emerald-700"}`}>{t.amount_kobo < 0 ? "−" : "+"}{kobo(Math.abs(t.amount_kobo))}</td>
                      <td className="py-2 text-right text-ink-500">{new Date(t.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

function SummaryCard({ title, value }: { title: string; value: string }) {
  return (
    <div className="card p-4">
      <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-500">{title}</div>
      <div className="mt-1 font-display text-2xl font-black text-navy tabular-nums">{value}</div>
    </div>
  );
}

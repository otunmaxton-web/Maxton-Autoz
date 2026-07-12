"use client";
/** Admin reports — one-click CSV exports of every core dataset. */
import { useState } from "react";
import { FileDown, Loader2, AlertCircle, CheckCircle2 } from "lucide-react";
import AdminShell from "@/components/admin/AdminShell";
import { useAuth } from "@/lib/authContext";

type Report = { label: string; description: string; url: string; key: string };

const REPORTS: Report[] = [
  { label: "Users", description: "All registered accounts with role and join date.", url: "/api/admin/users", key: "users" },
  { label: "Bookings", description: "Every service booking with status and assignment.", url: "/api/admin/bookings", key: "bookings" },
  { label: "Quotes", description: "Quote requests (photo payloads excluded).", url: "/api/admin/quotes", key: "quotes" },
  { label: "Jobs", description: "Dispatched jobs with mechanic + booking context.", url: "/api/admin/jobs", key: "jobs" },
  { label: "Professionals", description: "Pro applications with KYC + wallet summary.", url: "/api/admin/professionals", key: "professionals" },
  { label: "Withdrawals", description: "Cashout requests with bank snapshots.", url: "/api/admin/withdrawals", key: "withdrawals" },
  { label: "Wallets", description: "Balances per pro (available / escrow / lifetime).", url: "/api/admin/wallets", key: "wallets" },
  { label: "Contacts", description: "Website contact-form submissions.", url: "/api/admin/contacts", key: "contacts" },
];

/** Flatten rows into CSV: keeps scalar fields only, truncates long strings. */
function toCsv(rows: Record<string, unknown>[]): string {
  const keys: string[] = [];
  for (const row of rows) {
    for (const [k, v] of Object.entries(row)) {
      if (v !== null && typeof v === "object") continue; // skip nested docs/arrays
      if (!keys.includes(k)) keys.push(k);
    }
  }
  const esc = (v: unknown) => {
    if (v === null || v === undefined) return "";
    let s = String(v);
    if (s.length > 300) s = s.slice(0, 300) + "…";
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [keys.join(",")];
  for (const row of rows) lines.push(keys.map((k) => esc((row as Record<string, unknown>)[k])).join(","));
  return lines.join("\n");
}

export default function AdminReportsPage() { return <AdminShell><Inner /></AdminShell>; }

function Inner() {
  const { fetchAuthed } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function download(r: Report) {
    setBusy(r.key); setError(null); setDone(null);
    try {
      const res = await fetchAuthed(r.url);
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      const rows: Record<string, unknown>[] = data[r.key] || [];
      const csv = toCsv(rows);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `maxton-${r.key}-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
      setDone(r.key);
    } catch (e: any) { setError(`${r.label}: ${e?.message || "export failed"}`); }
    finally { setBusy(null); }
  }

  return (
    <>
      <div>
        <h1 className="h2 mt-2 text-navy">Reports.</h1>
        <p className="mt-2 text-sm text-ink-500">Export live platform data as CSV — opens directly in Excel / Google Sheets.</p>
      </div>

      {error && (
        <div className="mt-4 flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
          <AlertCircle size={16} className="shrink-0 mt-0.5" /><span>{error}</span>
        </div>
      )}

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {REPORTS.map((r) => (
          <div key={r.key} className="card p-5 flex items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-extrabold text-navy">{r.label}</h3>
              <p className="mt-1 text-xs text-ink-500">{r.description}</p>
            </div>
            <button onClick={() => download(r)} disabled={busy !== null}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-navy hover:bg-navy/90 text-white px-4 py-2 text-xs font-bold disabled:opacity-50">
              {busy === r.key ? <Loader2 size={12} className="animate-spin" /> : done === r.key ? <CheckCircle2 size={12} /> : <FileDown size={12} />}
              CSV
            </button>
          </div>
        ))}
      </div>
    </>
  );
}

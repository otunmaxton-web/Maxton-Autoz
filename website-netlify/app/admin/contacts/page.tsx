"use client";
/** Admin contact-form inbox — reads contact_messages from Postgres. */
import { useCallback, useEffect, useState } from "react";
import { Loader2, Search, Mail, AlertCircle, Archive, MailOpen, Reply } from "lucide-react";
import AdminShell from "@/components/admin/AdminShell";
import { useAuth } from "@/lib/authContext";

type Contact = {
  id: number; contact_id: string; name: string; email: string; phone: string;
  topic: string; message: string; status: string; source: string; created_at: string;
};

const STATUSES = ["new", "read", "replied", "archived"] as const;

export default function AdminContactsPage() { return <AdminShell><Inner /></AdminShell>; }

function Inner() {
  const { fetchAuthed, isAuthenticated } = useAuth();
  const [rows, setRows] = useState<Contact[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [status, setStatus] = useState<string>("new");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      if (q.trim()) params.set("q", q.trim());
      const res = await fetchAuthed(`/api/admin/contacts?${params.toString()}`);
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setRows(data.contacts || []);
      const c: Record<string, number> = {};
      (data.counts || []).forEach((r: { status: string; count: number }) => { c[r.status] = r.count; });
      setCounts(c);
    } catch (e: any) { setError(e?.message || "Failed to load"); }
    finally { setLoading(false); }
  }, [fetchAuthed, status, q]);

  useEffect(() => { if (isAuthenticated) load(); }, [isAuthenticated, load]);

  async function setContactStatus(id: number, next: string) {
    setBusyId(id); setError(null);
    try {
      const res = await fetchAuthed(`/api/admin/contacts`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: next }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      await load();
    } catch (e: any) { setError(e?.message || "Failed"); }
    finally { setBusyId(null); }
  }

  return (
    <>
      <div>
        <h1 className="h2 mt-2 text-navy">Contact messages.</h1>
        <p className="mt-2 text-sm text-ink-500">Enquiries submitted through the website contact form.</p>
      </div>

      <div className="mt-8 flex flex-wrap gap-3 items-center">
        {STATUSES.map((st) => (
          <button key={st} onClick={() => setStatus(st)} className={`px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-[0.12em] transition ${status === st ? "bg-navy text-white" : "bg-white text-navy border border-ink-200 hover:bg-ink-50"}`}>
            {st} {typeof counts[st] === "number" ? <span className="ml-1 opacity-70">{counts[st]}</span> : null}
          </button>
        ))}
        <div className="relative ml-auto">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") load(); }} placeholder="Search name, email or message…" className="pl-9 pr-3 py-2 rounded-full border border-ink-200 bg-white text-sm w-64 focus:outline-none focus:ring-2 focus:ring-navy/20" />
        </div>
      </div>

      {error && (
        <div className="mt-4 flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
          <AlertCircle size={16} className="shrink-0 mt-0.5" /><span>{error}</span>
        </div>
      )}

      <div className="mt-6 space-y-3">
        {loading ? (
          <div className="card p-6"><Loader2 size={18} className="animate-spin" /></div>
        ) : rows.length === 0 ? (
          <div className="card p-8 text-center"><Mail size={32} className="text-ink-400 inline-block" /><p className="mt-3 text-sm text-ink-500">No {status} messages.</p></div>
        ) : rows.map((c) => {
          const isOpen = expanded === c.id;
          return (
            <div key={c.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-[11px] font-bold text-ink-500">{c.contact_id}</span>
                    <Pill status={c.status} />
                    <span className="text-[10px] font-bold uppercase tracking-[0.1em] bg-navy/10 text-navy px-2 py-0.5 rounded">{c.topic}</span>
                  </div>
                  <div className="mt-2 font-display text-lg font-black text-navy">{c.name}</div>
                  <div className="mt-1 text-sm text-ink-700">{c.email}{c.phone ? ` · ${c.phone}` : ""}</div>
                  <p className={`mt-2 text-sm text-ink-700 ${isOpen ? "" : "line-clamp-2"}`}>{c.message}</p>
                  {c.message.length > 160 && (
                    <button onClick={() => setExpanded(isOpen ? null : c.id)} className="mt-1 text-[11px] font-bold text-navy underline underline-offset-2">
                      {isOpen ? "Show less" : "Show more"}
                    </button>
                  )}
                  <p className="mt-2 text-[11px] text-ink-500">Received {new Date(c.created_at).toLocaleString()}</p>
                </div>
                <div className="flex flex-col gap-2 shrink-0">
                  {c.status === "new" && (
                    <button disabled={busyId === c.id} onClick={() => setContactStatus(c.id, "read")} className="inline-flex items-center gap-1.5 rounded-full border border-ink-200 bg-white text-navy px-3 py-1.5 text-xs font-bold hover:bg-ink-50 disabled:opacity-60"><MailOpen size={12}/> Mark read</button>
                  )}
                  {(c.status === "new" || c.status === "read") && (
                    <button disabled={busyId === c.id} onClick={() => setContactStatus(c.id, "replied")} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold disabled:opacity-60"><Reply size={12}/> Mark replied</button>
                  )}
                  {c.status !== "archived" && (
                    <button disabled={busyId === c.id} onClick={() => setContactStatus(c.id, "archived")} className="inline-flex items-center gap-1.5 rounded-full border border-ink-200 bg-white text-navy px-3 py-1.5 text-xs font-bold hover:bg-ink-50 disabled:opacity-60"><Archive size={12}/> Archive</button>
                  )}
                  <a href={`mailto:${c.email}?subject=Re: your Maxton Autoz enquiry`} className="inline-flex items-center gap-1.5 rounded-full bg-navy hover:bg-navy/90 text-white px-3 py-1.5 text-xs font-bold justify-center"><Mail size={12}/> Reply by email</a>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

function Pill({ status }: { status: string }) {
  const s: Record<string, string> = {
    new: "bg-amber-100 text-amber-800",
    read: "bg-sky-100 text-sky-800",
    replied: "bg-emerald-100 text-emerald-800",
    archived: "bg-ink-100 text-ink-700",
  };
  return <span className={`text-[10px] font-bold uppercase tracking-[0.1em] px-2 py-0.5 rounded ${s[status] || "bg-ink-100 text-ink-700"}`}>{status}</span>;
}

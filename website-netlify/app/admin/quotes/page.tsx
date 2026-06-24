"use client";
import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { Search, Trash2, AlertCircle, Camera, X } from "lucide-react";
import AdminShell from "@/components/admin/AdminShell";
import { useAuth } from "@/lib/authContext";

type Quote = {
  id: string; _id: string;
  name: string; email: string; phone: string;
  service: string; vehicle: string; description: string;
  photo_count: number; photos?: string[];
  status: string; user_id: string | null; created_at: string;
};

const STATUSES = ["new", "reviewing", "sent", "approved", "declined"] as const;
const STATUS_STYLE: Record<string, string> = {
  new: "bg-amber-100 text-amber-800",
  reviewing: "bg-sky-100 text-sky-800",
  sent: "bg-emerald-100 text-emerald-700",
  approved: "bg-emerald-100 text-emerald-700",
  declined: "bg-rose-100 text-rose-700",
};

export default function AdminQuotesPage() {
  return <AdminShell><Inner /></AdminShell>;
}

function Inner() {
  const { fetchAuthed, isAuthenticated } = useAuth();
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [busyId, setBusyId] = useState("");
  const [viewing, setViewing] = useState<Quote | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setErr("");
    try {
      const p = new URLSearchParams();
      if (q.trim()) p.set("q", q.trim());
      if (filter) p.set("status", filter);
      const res = await fetchAuthed(`/api/admin/quotes${p.toString() ? "?" + p : ""}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) setErr(String(data.error || "failed_to_load"));
      else setQuotes(data.quotes || []);
    } catch { setErr("Network error."); }
    finally { setLoading(false); }
  }, [fetchAuthed, q, filter]);

  useEffect(() => { if (isAuthenticated) load(); }, [isAuthenticated, load]);

  async function updateStatus(qt: Quote, status: string) {
    setBusyId(qt._id);
    try {
      const res = await fetchAuthed(`/api/admin/quotes?id=${qt._id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) setErr(String(data.error || "failed_to_update"));
      else setQuotes((qs) => qs.map((x) => x._id === qt._id ? { ...x, status } : x));
    } catch { setErr("Network error."); }
    finally { setBusyId(""); }
  }

  async function viewWithPhotos(qt: Quote) {
    setViewing({ ...qt, photos: [] });
    try {
      const res = await fetchAuthed(`/api/admin/quotes?with_photos=1`);
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        const full = (data.quotes || []).find((x: Quote) => x._id === qt._id);
        if (full) setViewing(full);
      }
    } catch {}
  }

  async function remove(qt: Quote) {
    if (!confirm(`Delete quote ${qt.id}?`)) return;
    setBusyId(qt._id);
    try {
      const res = await fetchAuthed(`/api/admin/quotes?id=${qt._id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) setErr(String(data.error || "failed_to_delete"));
      else setQuotes((qs) => qs.filter((x) => x._id !== qt._id));
    } catch { setErr("Network error."); }
    finally { setBusyId(""); }
  }

  return (
    <div>
      <h1 className="h2 text-navy">Quotes.</h1>
      <p className="mt-2 text-sm text-ink-500">Review quote requests and update their status as you respond.</p>

      <div className="mt-6 flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && load()}
            placeholder="Search name / email / quote ID…"
            className="w-full rounded-xl bg-white border border-ink-200 pl-10 pr-4 py-2.5 text-sm font-medium text-navy outline-none focus:border-navy" />
        </div>
        <select value={filter} onChange={(e) => setFilter(e.target.value)}
          className="rounded-xl bg-white border border-ink-200 px-3 py-2.5 text-sm font-medium text-navy outline-none focus:border-navy">
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <button onClick={load} className="btn-primary">Apply</button>
      </div>

      {err && (
        <div className="mt-4 flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
          <AlertCircle size={16} className="shrink-0 mt-0.5" /><span>{err}</span>
        </div>
      )}

      <div className="mt-6 space-y-3">
        {loading ? <p className="text-sm text-ink-500">Loading quotes…</p>
         : quotes.length === 0 ? <p className="text-sm text-ink-500">No quotes match.</p>
         : quotes.map((qt) => (
          <div key={qt._id} className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-base font-extrabold text-navy capitalize">{qt.service.replace(/-/g, " ")}</span>
                  <span className={`text-[10px] font-black uppercase tracking-[0.14em] px-2 py-0.5 rounded-full ${STATUS_STYLE[qt.status] || "bg-ink-100 text-ink-700"}`}>{qt.status}</span>
                  {qt.photo_count > 0 && (
                    <button onClick={() => viewWithPhotos(qt)} className="inline-flex items-center gap-1 text-[10px] font-bold text-navy underline">
                      <Camera size={11} /> {qt.photo_count} photo{qt.photo_count !== 1 ? "s" : ""}
                    </button>
                  )}
                </div>
                <div className="mt-1 text-xs text-ink-500">
                  <span className="font-bold text-navy">{qt.name}</span> · {qt.email} · {qt.phone}
                </div>
                {qt.vehicle && <div className="mt-1 text-xs text-ink-500">Vehicle: <span className="font-bold text-navy">{qt.vehicle}</span></div>}
                <p className="mt-2 text-sm text-ink-500 line-clamp-3">{qt.description}</p>
              </div>
              <div className="text-right">
                <div className="text-[11px] font-bold text-ink-500">#{qt.id}</div>
                <div className="mt-2 flex items-center gap-1">
                  <select value={qt.status} onChange={(e) => updateStatus(qt, e.target.value)} disabled={busyId === qt._id}
                    className="rounded-lg bg-ink-50 border border-ink-200 px-2 py-1.5 text-xs font-bold text-navy outline-none focus:border-navy">
                    {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <button onClick={() => remove(qt)} disabled={busyId === qt._id} aria-label="Delete"
                    className="h-8 w-8 grid place-items-center rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-30"><Trash2 size={14} /></button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {viewing && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-navy/60 backdrop-blur-sm p-4" onClick={() => setViewing(null)}>
          <div className="card w-full max-w-2xl p-6 max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="h3 text-navy">Quote photos — #{viewing.id}</h2>
              <button onClick={() => setViewing(null)} className="h-9 w-9 grid place-items-center rounded-full text-ink-500 hover:bg-ink-100"><X size={16} /></button>
            </div>
            {viewing.photos && viewing.photos.length > 0 ? (
              <div className="grid grid-cols-2 gap-3">
                {viewing.photos.map((src, i) => (
                  <div key={i} className="relative aspect-square rounded-xl overflow-hidden border border-ink-200">
                    <Image src={src} alt={`Photo ${i + 1}`} fill sizes="300px" className="object-cover" />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-ink-500">Loading photos…</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

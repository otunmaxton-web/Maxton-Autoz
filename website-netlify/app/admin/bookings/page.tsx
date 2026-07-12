"use client";
import { useCallback, useEffect, useState } from "react";
import { Search, Trash2, AlertCircle, User } from "lucide-react";
import AdminShell from "@/components/admin/AdminShell";
import { useAuth } from "@/lib/authContext";

type Booking = {
  id: string; _id: string;
  name: string; email: string; phone: string;
  service: string; vehicle: string;
  preferred_date: string; preferred_time: string;
  location: string; notes: string;
  status: string; user_id: string | null; created_at: string;
  cancellation_fee_kobo?: number | null;
  // Session B follow-up — live dispatch visibility
  assigned_mechanic_id: number | null;
  assigned_mechanic_name: string | null;
  job_status: string | null;
};

const STATUSES = ["pending", "confirmed", "in_progress", "completed", "cancelled"] as const;
const STATUS_STYLE: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  confirmed: "bg-emerald-100 text-emerald-700",
  in_progress: "bg-sky-100 text-sky-800",
  completed: "bg-ink-100 text-ink-700",
  cancelled: "bg-rose-100 text-rose-700",
};

export default function AdminBookingsPage() {
  return <AdminShell><Inner /></AdminShell>;
}

function Inner() {
  const { fetchAuthed, isAuthenticated } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [busyId, setBusyId] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setErr("");
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (filter) params.set("status", filter);
      const res = await fetchAuthed(`/api/admin/bookings${params.toString() ? "?" + params : ""}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) setErr(String(data.error || "failed_to_load"));
      else setBookings(data.bookings || []);
    } catch { setErr("Network error."); }
    finally { setLoading(false); }
  }, [fetchAuthed, q, filter]);

  useEffect(() => { if (isAuthenticated) load(); }, [isAuthenticated, load]);

  // Auto-refresh every 12s so admin sees live dispatch updates without WS.
  useEffect(() => {
    if (!isAuthenticated) return;
    const t = setInterval(() => { load(); }, 12000);
    return () => clearInterval(t);
  }, [isAuthenticated, load]);

  async function updateStatus(b: Booking, status: string) {
    setBusyId(b._id);
    try {
      const res = await fetchAuthed(`/api/admin/bookings?id=${b._id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) setErr(String(data.error || "failed_to_update"));
      else setBookings((bs) => bs.map((x) => x._id === b._id ? { ...x, status } : x));
    } catch { setErr("Network error."); }
    finally { setBusyId(""); }
  }

  async function remove(b: Booking) {
    if (!confirm(`Delete booking ${b.id}?`)) return;
    setBusyId(b._id);
    try {
      const res = await fetchAuthed(`/api/admin/bookings?id=${b._id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) setErr(String(data.error || "failed_to_delete"));
      else setBookings((bs) => bs.filter((x) => x._id !== b._id));
    } catch { setErr("Network error."); }
    finally { setBusyId(""); }
  }

  return (
    <div>
      <h1 className="h2 text-navy">Bookings.</h1>
      <p className="mt-2 text-sm text-ink-500">Review and update service bookings from every customer.</p>

      <div className="mt-6 flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && load()}
            placeholder="Search name / email / booking ID…"
            className="w-full rounded-xl bg-white border border-ink-200 pl-10 pr-4 py-2.5 text-sm font-medium text-navy outline-none focus:border-navy" />
        </div>
        <select value={filter} onChange={(e) => setFilter(e.target.value)}
          className="rounded-xl bg-white border border-ink-200 px-3 py-2.5 text-sm font-medium text-navy outline-none focus:border-navy">
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
        </select>
        <button onClick={load} className="btn-primary">Apply</button>
      </div>

      {err && (
        <div className="mt-4 flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
          <AlertCircle size={16} className="shrink-0 mt-0.5" /><span>{err}</span>
        </div>
      )}

      <div className="mt-6 space-y-3">
        {loading ? <p className="text-sm text-ink-500">Loading bookings…</p>
         : bookings.length === 0 ? <p className="text-sm text-ink-500">No bookings match.</p>
         : bookings.map((b) => (
          <div key={b._id} className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-base font-extrabold text-navy capitalize">{b.service.replace(/-/g, " ")}</span>
                  <span className={`text-[10px] font-black uppercase tracking-[0.14em] px-2 py-0.5 rounded-full ${STATUS_STYLE[b.status] || "bg-ink-100 text-ink-700"}`}>{b.status.replace("_", " ")}</span>
                  {b.status === "cancelled" && b.cancellation_fee_kobo ? (
                    <span className="ml-2 text-[10px] font-black uppercase tracking-[0.1em] bg-rose-100 text-rose-800 px-1.5 py-0.5 rounded" title="30% cancellation service charge">
                      ₦{(Number(b.cancellation_fee_kobo) / 100).toLocaleString()} fee
                    </span>
                  ) : null}
                </div>
                <div className="mt-1 text-xs text-ink-500">
                  <span className="font-bold text-navy">{b.name}</span> · {b.email} · {b.phone}
                </div>
                <div className="mt-1 text-xs text-ink-500">
                  {b.preferred_date} {b.preferred_time} · {b.location}
                </div>
                {b.vehicle && <div className="mt-1 text-xs text-ink-500">Vehicle: <span className="font-bold text-navy">{b.vehicle}</span></div>}
                {/* Assigned pro row — live from the jobs table via the /api/admin/bookings enrichment. */}
                <div className="mt-1.5 flex items-center gap-1.5 text-xs">
                  <User size={12} className={b.assigned_mechanic_id ? "text-emerald-700" : "text-ink-400"} />
                  {b.assigned_mechanic_id ? (
                    <span className="font-bold text-emerald-700">
                      {b.assigned_mechanic_name || `mechanic-${b.assigned_mechanic_id}`}
                      {b.job_status && <span className="ml-2 text-[10px] uppercase tracking-[0.1em] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">{b.job_status}</span>}
                    </span>
                  ) : (
                    <span className="text-ink-400">Awaiting dispatch</span>
                  )}
                </div>
                {b.notes && <p className="mt-2 text-xs text-ink-500 line-clamp-2">{b.notes}</p>}
              </div>
              <div className="text-right">
                <div className="text-[11px] font-bold text-ink-500">#{b.id}</div>
                <div className="mt-2 flex items-center gap-1">
                  <select value={b.status} onChange={(e) => updateStatus(b, e.target.value)} disabled={busyId === b._id}
                    className="rounded-lg bg-ink-50 border border-ink-200 px-2 py-1.5 text-xs font-bold text-navy outline-none focus:border-navy">
                    {STATUSES.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
                  </select>
                  <button onClick={() => remove(b)} disabled={busyId === b._id} aria-label="Delete"
                    className="h-8 w-8 grid place-items-center rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-30"><Trash2 size={14} /></button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

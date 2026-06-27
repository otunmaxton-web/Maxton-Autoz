"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/authContext";

type Booking = {
  id: string;
  booking_id: string;
  name: string;
  email: string;
  phone: string;
  service: string;
  vehicle: string;
  location: string;
  status: string;
  created_at: string;
  price_kobo?: number | null;
};

type Job = {
  id: string;
  booking_id: string;
  mechanic_id: string;
  status: string;
  offered_at: string | null;
  accepted_at: string | null;
  started_at: string | null;
  booking: Booking | null;
};

type Mechanic = {
  id: string;
  user_id: string;
  status: string;
  online: boolean;
  rating: number | null;
  specialties: string[];
};

type Queue = {
  ok: boolean;
  unassigned: Booking[];
  escalated: Booking[];
  active_jobs: Job[];
  counts: { unassigned: number; escalated: number; active: number };
};

const REFRESH_MS = 15_000;

function naira(kobo: number | null | undefined): string {
  if (kobo == null) return "—";
  return `₦${(kobo / 100).toLocaleString()}`;
}

function timeAgo(iso: string): string {
  const d = Date.now() - new Date(iso).getTime();
  const m = Math.floor(d / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export default function DispatcherPage() {
  const { fetchAuthed, isAuthenticated, user, isLoading } = useAuth();
  const [queue, setQueue] = useState<Queue | null>(null);
  const [mechanics, setMechanics] = useState<Mechanic[]>([]);
  const [err, setErr] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [dispatchTarget, setDispatchTarget] = useState<{ booking: Booking; mechanicId: string } | null>(null);
  const [reassignTarget, setReassignTarget] = useState<{ job: Job; mechanicId: string; reason: string } | null>(null);

  const loadAll = useCallback(async () => {
    setRefreshing(true);
    try {
      const [qRes, mRes] = await Promise.all([
        fetchAuthed("/api/admin/dispatcher/queue"),
        fetchAuthed("/api/admin/mechanics?status=approved"),
      ]);
      const [q, m] = await Promise.all([
        qRes.json().catch(() => ({})),
        mRes.json().catch(() => ({})),
      ]);
      if (!qRes.ok || !q.ok) setErr(String(q.error || "failed_to_load_queue"));
      else { setQueue(q); setErr(""); }
      if (mRes.ok && m.ok) setMechanics(m.mechanics || []);
    } catch {
      setErr("Network error.");
    } finally {
      setRefreshing(false);
    }
  }, [fetchAuthed]);

  useEffect(() => { if (isAuthenticated) loadAll(); }, [isAuthenticated, loadAll]);
  useEffect(() => {
    if (!autoRefresh || !isAuthenticated) return;
    const id = setInterval(loadAll, REFRESH_MS);
    return () => clearInterval(id);
  }, [autoRefresh, isAuthenticated, loadAll]);

  if (isLoading) return <div className="min-h-screen bg-slate-50 grid place-items-center text-slate-500">Loading…</div>;
  if (!isAuthenticated || !user) {
    return (
      <div className="min-h-screen bg-slate-50 grid place-items-center px-4">
        <div className="max-w-md text-center space-y-3">
          <h1 className="text-2xl font-bold text-slate-900">Dispatcher console</h1>
          <p className="text-slate-600">Please sign in to access the dispatcher dashboard.</p>
          <Link href="/login" className="inline-block bg-slate-900 text-white px-5 py-2.5 rounded-full font-semibold">Sign in</Link>
        </div>
      </div>
    );
  }
  if (!["dispatcher", "admin", "super_admin"].includes(user.role)) {
    return (
      <div className="min-h-screen bg-slate-50 grid place-items-center px-4">
        <div className="max-w-md text-center space-y-3">
          <h1 className="text-2xl font-bold text-slate-900">403 — Not authorized</h1>
          <p className="text-slate-600">Your account ({user.role}) does not have dispatcher permissions.</p>
          <Link href="/dashboard" className="inline-block bg-slate-900 text-white px-5 py-2.5 rounded-full font-semibold">Back to dashboard</Link>
        </div>
      </div>
    );
  }

  const dispatchBooking = async () => {
    if (!dispatchTarget?.mechanicId) return;
    const res = await fetchAuthed("/api/admin/jobs/dispatch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ booking_id: Number(dispatchTarget.booking.id), mechanic_id: Number(dispatchTarget.mechanicId) }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      setErr(String(j.error || "dispatch_failed"));
    } else {
      setDispatchTarget(null);
      loadAll();
    }
  };

  const reassignJob = async () => {
    if (!reassignTarget?.mechanicId) return;
    const res = await fetchAuthed("/api/admin/jobs/reassign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ job_id: Number(reassignTarget.job.id), new_mechanic_id: Number(reassignTarget.mechanicId), reason: reassignTarget.reason || "" }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      setErr(String(j.error || "reassign_failed"));
    } else {
      setReassignTarget(null);
      loadAll();
    }
  };

  const escalate = async (booking: Booking, reason: string) => {
    const res = await fetchAuthed("/api/admin/bookings/escalate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ booking_id: Number(booking.id), reason }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      setErr(String(j.error || "escalate_failed"));
    } else {
      loadAll();
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Dispatcher console</h1>
            <p className="text-sm text-slate-500">Live working set — refreshes every 15s</p>
          </div>
          <div className="flex items-center gap-3">
            <label className="text-sm text-slate-600 flex items-center gap-2">
              <input type="checkbox" checked={autoRefresh} onChange={(e) => setAutoRefresh(e.target.checked)} />
              Auto-refresh
            </label>
            <button onClick={loadAll} disabled={refreshing} className="px-3 py-1.5 rounded-full bg-slate-900 text-white text-sm font-semibold disabled:opacity-50">
              {refreshing ? "Refreshing…" : "Refresh"}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        {err && <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm">{err}</div>}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard label="Unassigned" value={queue?.counts.unassigned ?? 0} tone="red" />
          <StatCard label="Escalated" value={queue?.counts.escalated ?? 0} tone="amber" />
          <StatCard label="Active jobs" value={queue?.counts.active ?? 0} tone="blue" />
        </div>

        {/* Unassigned bookings */}
        <Section title="Unassigned bookings" empty="No unassigned bookings — every customer is being looked after.">
          {(queue?.unassigned || []).map((b) => (
            <Row key={b.id}>
              <div className="flex-1 min-w-0">
                <div className="font-semibold truncate">{b.service || "Service"} — {b.name}</div>
                <div className="text-xs text-slate-500 mt-0.5">{b.vehicle} · {b.location || "no location"} · {timeAgo(b.created_at)}</div>
              </div>
              <div className="text-sm text-slate-600 tabular-nums">{naira(b.price_kobo)}</div>
              <button
                onClick={() => setDispatchTarget({ booking: b, mechanicId: "" })}
                className="px-3 py-1.5 rounded-full bg-slate-900 text-white text-xs font-semibold"
              >Dispatch</button>
              <button
                onClick={() => escalate(b, "no available mechanic")}
                className="px-3 py-1.5 rounded-full border border-amber-400 text-amber-700 text-xs font-semibold"
              >Escalate</button>
            </Row>
          ))}
        </Section>

        {/* Escalated */}
        <Section title="Escalated / emergencies" empty="Nothing escalated right now.">
          {(queue?.escalated || []).map((b) => (
            <Row key={b.id} tone="amber">
              <div className="flex-1 min-w-0">
                <div className="font-semibold truncate">⚠️ {b.service} — {b.name}</div>
                <div className="text-xs text-slate-500 mt-0.5">{b.vehicle} · {b.phone}</div>
              </div>
              <button
                onClick={() => setDispatchTarget({ booking: b, mechanicId: "" })}
                className="px-3 py-1.5 rounded-full bg-red-600 text-white text-xs font-semibold"
              >Dispatch now</button>
            </Row>
          ))}
        </Section>

        {/* Active jobs */}
        <Section title="Active jobs" empty="No mechanics on the road right now.">
          {(queue?.active_jobs || []).map((j) => (
            <Row key={j.id}>
              <div className="flex-1 min-w-0">
                <div className="font-semibold truncate">{j.booking?.service || "Service"} <span className="text-slate-400">·</span> Mechanic #{j.mechanic_id}</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Status: <span className="font-semibold">{j.status}</span>
                  {j.offered_at ? ` · offered ${timeAgo(j.offered_at)}` : ""}
                  {j.accepted_at ? ` · accepted ${timeAgo(j.accepted_at)}` : ""}
                </div>
              </div>
              <button
                onClick={() => setReassignTarget({ job: j, mechanicId: "", reason: "" })}
                className="px-3 py-1.5 rounded-full border border-slate-300 text-slate-700 text-xs font-semibold"
              >Reassign</button>
            </Row>
          ))}
        </Section>
      </main>

      {/* Dispatch modal */}
      {dispatchTarget && (
        <Modal title="Dispatch booking" onClose={() => setDispatchTarget(null)}>
          <div className="space-y-3">
            <p className="text-sm text-slate-600">{dispatchTarget.booking.service} — {dispatchTarget.booking.name}</p>
            <label className="block text-xs font-bold text-slate-600 uppercase tracking-wide">Mechanic</label>
            <select
              value={dispatchTarget.mechanicId}
              onChange={(e) => setDispatchTarget((s) => s && { ...s, mechanicId: e.target.value })}
              className="w-full border border-slate-300 rounded-lg px-3 py-2"
            >
              <option value="">Select mechanic…</option>
              {mechanics.map((m) => (
                <option key={m.id} value={m.id}>
                  #{m.id} {m.specialties.length ? `(${m.specialties.join(", ")})` : ""} {m.online ? "🟢" : "⚪"}
                </option>
              ))}
            </select>
            <div className="flex gap-2 pt-2">
              <button onClick={dispatchBooking} disabled={!dispatchTarget.mechanicId} className="flex-1 bg-slate-900 text-white py-2 rounded-full font-semibold disabled:opacity-50">Confirm dispatch</button>
              <button onClick={() => setDispatchTarget(null)} className="px-4 py-2 rounded-full border border-slate-300">Cancel</button>
            </div>
          </div>
        </Modal>
      )}

      {/* Reassign modal */}
      {reassignTarget && (
        <Modal title="Reassign job" onClose={() => setReassignTarget(null)}>
          <div className="space-y-3">
            <p className="text-sm text-slate-600">Job #{reassignTarget.job.id} (currently {reassignTarget.job.status})</p>
            <label className="block text-xs font-bold text-slate-600 uppercase tracking-wide">New mechanic</label>
            <select
              value={reassignTarget.mechanicId}
              onChange={(e) => setReassignTarget((s) => s && { ...s, mechanicId: e.target.value })}
              className="w-full border border-slate-300 rounded-lg px-3 py-2"
            >
              <option value="">Select mechanic…</option>
              {mechanics
                .filter((m) => String(m.id) !== reassignTarget.job.mechanic_id)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    #{m.id} {m.specialties.length ? `(${m.specialties.join(", ")})` : ""} {m.online ? "🟢" : "⚪"}
                  </option>
                ))}
            </select>
            <label className="block text-xs font-bold text-slate-600 uppercase tracking-wide">Reason</label>
            <textarea
              value={reassignTarget.reason}
              onChange={(e) => setReassignTarget((s) => s && { ...s, reason: e.target.value })}
              placeholder="e.g. mechanic stuck in traffic"
              rows={3}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
            <div className="flex gap-2 pt-2">
              <button onClick={reassignJob} disabled={!reassignTarget.mechanicId} className="flex-1 bg-slate-900 text-white py-2 rounded-full font-semibold disabled:opacity-50">Confirm reassign</button>
              <button onClick={() => setReassignTarget(null)} className="px-4 py-2 rounded-full border border-slate-300">Cancel</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function StatCard({ label, value, tone }: { label: string; value: number; tone: "red" | "amber" | "blue" }) {
  const toneClass = tone === "red" ? "bg-red-50 text-red-700 border-red-200" : tone === "amber" ? "bg-amber-50 text-amber-700 border-amber-200" : "bg-blue-50 text-blue-700 border-blue-200";
  return (
    <div className={`rounded-2xl border p-5 ${toneClass}`}>
      <div className="text-xs font-bold uppercase tracking-wider opacity-80">{label}</div>
      <div className="text-3xl font-black mt-2 tabular-nums">{value}</div>
    </div>
  );
}

function Section({ title, empty, children }: { title: string; empty: string; children: React.ReactNode }) {
  const hasChildren = Array.isArray(children) ? children.length > 0 : !!children;
  return (
    <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="px-5 py-3 border-b border-slate-200 bg-slate-50">
        <h2 className="font-bold text-sm tracking-wide uppercase text-slate-700">{title}</h2>
      </div>
      <div>
        {hasChildren ? children : <p className="px-5 py-8 text-center text-sm text-slate-400">{empty}</p>}
      </div>
    </section>
  );
}

function Row({ children, tone }: { children: React.ReactNode; tone?: "amber" }) {
  const bg = tone === "amber" ? "bg-amber-50/50" : "";
  return (
    <div className={`flex items-center gap-3 px-5 py-3 border-b border-slate-100 last:border-b-0 ${bg}`}>{children}</div>
  );
}

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 bg-black/40 z-50 grid place-items-center px-4" onClick={onClose}>
      <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-bold mb-3">{title}</h3>
        {children}
      </div>
    </div>
  );
}

"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Users, Calendar, ClipboardList, Clock, AlertCircle, ShieldCheck, RefreshCw, Wifi,
  Briefcase, Wrench, Banknote,
} from "lucide-react";
import AdminShell from "@/components/admin/AdminShell";
import { DashboardCharts, type Breakdowns } from "@/components/admin/AdminCharts";
import { useAuth } from "@/lib/authContext";

type Stats = {
  counts: {
    users: number; bookings: number; quotes: number; vehicles: number;
    pending_bookings: number; new_quotes: number;
    pros: number; pros_pending: number; pros_online: number;
    jobs_active: number; jobs_completed: number;
    revenue_kobo: number; withdrawals_pending: number; withdrawals_pending_kobo: number;
    contacts_new: number;
  };
  breakdowns?: Breakdowns;
  recent: {
    bookings: { id: string; name: string; email: string; service: string; status: string; created_at: string }[];
    quotes: { id: string; name: string; email: string; service: string; status: string; created_at: string }[];
    users: { id: string; name: string; email: string; role: string; created_at: string }[];
    contacts?: { id: string; name: string; email: string; topic: string; status: string; created_at: string }[];
  };
};

type Login = { id: string; email: string; name: string; ip: string; user_agent: string; at: string };

const REFRESH_MS = 15000;

export default function AdminPage() {
  return <AdminShell><Inner /></AdminShell>;
}

function Inner() {
  const { fetchAuthed, isAuthenticated } = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);
  const [logins, setLogins] = useState<Login[]>([]);
  const [err, setErr] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const [sr, lr] = await Promise.all([
        fetchAuthed("/api/admin/stats"),
        fetchAuthed("/api/admin/logins?limit=10"),
      ]);
      const [sd, ld] = await Promise.all([sr.json().catch(() => ({})), lr.json().catch(() => ({}))]);
      if (!sr.ok || !sd.ok) { setErr(String(sd.error || "failed_to_load")); return; }
      setStats(sd as Stats);
      if (lr.ok && ld.ok) setLogins(ld.logins || []);
      setErr("");
      setLastUpdated(new Date());
    } catch { setErr("Network error."); }
    finally { setRefreshing(false); }
  }, [fetchAuthed]);

  useEffect(() => { if (isAuthenticated) load(); }, [isAuthenticated, load]);

  // Live tracking: auto-refresh interval.
  useEffect(() => {
    if (!autoRefresh || !isAuthenticated) return;
    timerRef.current = setInterval(() => { load(); }, REFRESH_MS);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [autoRefresh, isAuthenticated, load]);

  if (err && !stats) return <Alert msg={err} />;
  if (!stats) return <p className="text-sm text-ink-500">Loading stats…</p>;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-1">
        <div>
          <h1 className="h2 text-navy">Overview.</h1>
          <p className="mt-1 text-sm text-ink-500">Live counts across the platform.</p>
        </div>

        {/* Live indicator + refresh control */}
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1.5">
            <span className="relative inline-flex h-2 w-2">
              <span className="absolute inline-flex h-2 w-2 rounded-full bg-emerald-500 opacity-75 animate-ping" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            <Wifi size={12} className="text-emerald-700" />
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-700">{autoRefresh ? "Live" : "Paused"}</span>
          </div>
          <button
            onClick={() => setAutoRefresh((a) => !a)}
            className="text-[11px] font-bold text-navy underline underline-offset-2"
            title="Toggle live tracking">
            {autoRefresh ? "Pause" : "Resume"}
          </button>
          <button
            onClick={load}
            disabled={refreshing}
            aria-label="Refresh now"
            className="h-8 w-8 grid place-items-center rounded-full text-navy hover:bg-ink-100 disabled:opacity-50">
            <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
          </button>
        </div>
      </div>
      {lastUpdated && (
        <p className="text-[11px] text-ink-500 mb-6">
          Last updated <time dateTime={lastUpdated.toISOString()}>{lastUpdated.toLocaleTimeString()}</time> · auto-refresh every {REFRESH_MS / 1000}s
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat title="Users" value={stats.counts.users} Icon={Users} href="/admin/users" />
        <Stat title="Bookings" value={stats.counts.bookings} hint={stats.counts.pending_bookings ? `${stats.counts.pending_bookings} pending` : undefined} Icon={Calendar} href="/admin/bookings" />
        <Stat title="Quotes" value={stats.counts.quotes} hint={stats.counts.new_quotes ? `${stats.counts.new_quotes} new` : undefined} Icon={ClipboardList} href="/admin/quotes" />
        <Stat title="Revenue" value={naira(stats.counts.revenue_kobo)} hint="completed jobs" Icon={Banknote} href="/admin/analytics" />
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat title="Professionals" value={stats.counts.pros ?? 0} hint={stats.counts.pros_pending ? `${stats.counts.pros_pending} awaiting approval` : undefined} Icon={Briefcase} href="/admin/professionals" />
        <Stat title="Pros online" value={stats.counts.pros_online ?? 0} Icon={Wifi} href="/admin/professionals" />
        <Stat title="Active jobs" value={stats.counts.jobs_active ?? 0} hint={stats.counts.jobs_completed ? `${stats.counts.jobs_completed} completed` : undefined} Icon={Wrench} href="/admin/jobs" />
        <Stat title="Pending payouts" value={stats.counts.withdrawals_pending ?? 0} hint={stats.counts.withdrawals_pending_kobo ? naira(stats.counts.withdrawals_pending_kobo) : undefined} Icon={Banknote} href="/admin/withdrawals" />
      </div>

      {/* Color-coded service & status breakdowns (matches mobile admin) */}
      <div className="mt-8">
        <div className="flex items-end justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm font-extrabold text-navy uppercase tracking-[0.1em]">Service breakdown</h2>
            <p className="text-xs text-ink-500 mt-1">Each service is color-coded — same palette across web & mobile admin.</p>
          </div>
        </div>
        <DashboardCharts breakdowns={stats.breakdowns} />
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-3">
        <Panel title="Recent users" empty="No users yet." link="/admin/users">
          {stats.recent.users.length === 0 ? null : stats.recent.users.map((u) => (
            <Row key={u.id} primary={u.name} secondary={u.email}
              right={<Pill text={u.role} variant={u.role === "admin" ? "navy" : "muted"} />}
              time={u.created_at} />
          ))}
        </Panel>
        <Panel title="Recent bookings" empty="No bookings yet." link="/admin/bookings">
          {stats.recent.bookings.length === 0 ? null : stats.recent.bookings.map((b) => (
            <Row key={b.id} primary={titleize(b.service)} secondary={`${b.name} · ${b.email}`}
              right={<Pill text={b.status.replace("_", " ")} />} time={b.created_at} />
          ))}
        </Panel>
        <Panel title="Recent quotes" empty="No quotes yet." link="/admin/quotes">
          {stats.recent.quotes.length === 0 ? null : stats.recent.quotes.map((q) => (
            <Row key={q.id} primary={titleize(q.service)} secondary={`${q.name} · ${q.email}`}
              right={<Pill text={q.status} />} time={q.created_at} />
          ))}
        </Panel>
        <Panel title="Recent contacts" empty="No contact messages yet." link="/admin/contacts">
          {(stats.recent.contacts || []).length === 0 ? null : (stats.recent.contacts || []).map((c) => (
            <Row key={c.id} primary={c.name} secondary={`${c.topic} · ${c.email}`}
              right={<Pill text={c.status} variant={c.status === "new" ? "navy" : "muted"} />} time={c.created_at} />
          ))}
        </Panel>
      </div>

      {/* Admin sign-in audit log */}
      <div className="mt-8 card p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck size={16} className="text-navy" />
            <h3 className="text-sm font-extrabold text-navy uppercase tracking-[0.1em]">Admin sign-ins</h3>
            <Pill text="audit log" variant="muted" />
          </div>
          <span className="text-[11px] text-ink-500">last 10</span>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm min-w-[640px]">
            <thead className="text-ink-500 text-[10px] font-bold uppercase tracking-[0.14em]">
              <tr className="border-b border-ink-200">
                <th className="text-left pb-2.5">Admin</th>
                <th className="text-left pb-2.5">IP address</th>
                <th className="text-left pb-2.5">User agent</th>
                <th className="text-right pb-2.5">When</th>
              </tr>
            </thead>
            <tbody>
              {logins.length === 0 ? (
                <tr><td colSpan={4} className="py-6 text-ink-500 text-center text-xs">No admin sign-ins recorded yet. Sign in once as admin to populate this audit log.</td></tr>
              ) : logins.map((l) => (
                <tr key={l.id} className="border-b border-ink-100 last:border-0">
                  <td className="py-2.5">
                    <div className="font-bold text-navy">{l.name}</div>
                    <div className="text-xs text-ink-500">{l.email}</div>
                  </td>
                  <td className="py-2.5 text-xs font-mono text-ink-500">{l.ip || "—"}</td>
                  <td className="py-2.5 text-xs text-ink-500 truncate max-w-[280px]" title={l.user_agent}>{shortAgent(l.user_agent)}</td>
                  <td className="py-2.5 text-right text-xs text-ink-500">{relTime(l.at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ---------- helpers ---------- */
function titleize(s: string) { return s.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()); }

function naira(k: number | undefined) { return `₦${((Number(k) || 0) / 100).toLocaleString("en-NG", { maximumFractionDigits: 0 })}`; }

function shortAgent(ua: string) {
  if (!ua) return "—";
  // Best-effort browser + OS extraction.
  const m = ua.match(/(Edg|Chrome|Firefox|Safari)\/[\d.]+/);
  const os = ua.match(/\(([^)]+)\)/);
  return `${m ? m[0].split("/")[0] : "Unknown"}${os ? " · " + os[1].split(";")[0] : ""}`;
}

function relTime(iso: string) {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60); if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60); if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24); if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString();
}

function Stat({ title, value, hint, Icon, href }: { title: string; value: number | string; hint?: string; Icon: React.ElementType; href?: string }) {
  const inner = (
    <div className="card p-5 h-full hover:border-navy/30 transition">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-500">{title}</span>
        <Icon size={16} className="text-navy" />
      </div>
      <div className="mt-2 font-display text-3xl font-black text-navy tabular-nums">{value}</div>
      {hint && <div className="mt-1 text-[11px] font-bold text-ember"><Clock size={10} className="inline mr-0.5" /> {hint}</div>}
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

function Panel({ title, empty, link, children }: { title: string; empty: string; link: string; children: React.ReactNode }) {
  const items = Array.isArray(children) ? children : [children];
  const hasItems = items.some((c) => c);
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-extrabold text-navy uppercase tracking-[0.1em]">{title}</h3>
        <Link href={link} className="text-[11px] font-bold text-navy underline underline-offset-2">View all</Link>
      </div>
      <div className="mt-4 space-y-3">{hasItems ? children : <p className="text-xs text-ink-500">{empty}</p>}</div>
    </div>
  );
}

function Row({ primary, secondary, right, time }: { primary: string; secondary: string; right?: React.ReactNode; time?: string }) {
  return (
    <div className="text-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold text-navy truncate capitalize">{primary}</span>
        {right}
      </div>
      <div className="flex items-center justify-between gap-2 mt-0.5">
        <div className="text-xs text-ink-500 truncate">{secondary}</div>
        {time && <div className="text-[10px] text-ink-400 shrink-0">{relTime(time)}</div>}
      </div>
    </div>
  );
}

function Pill({ text, variant = "default" }: { text: string; variant?: "default" | "navy" | "muted" }) {
  const cls = variant === "navy"
    ? "bg-navy text-white"
    : variant === "muted"
    ? "bg-ink-100 text-ink-700"
    : "bg-ink-100 text-ink-700";
  return <span className={`text-[10px] font-black uppercase tracking-[0.12em] px-1.5 py-0.5 rounded ${cls}`}>{text}</span>;
}

function Alert({ msg }: { msg: string }) {
  return (
    <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
      <AlertCircle size={16} className="shrink-0 mt-0.5" /><span>{msg}</span>
    </div>
  );
}

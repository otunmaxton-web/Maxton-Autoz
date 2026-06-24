"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Users, Calendar, ClipboardList, Car, Clock, AlertCircle } from "lucide-react";
import AdminShell from "@/components/admin/AdminShell";
import { useAuth } from "@/lib/authContext";

type Stats = {
  counts: { users: number; bookings: number; quotes: number; vehicles: number; pending_bookings: number; new_quotes: number };
  recent: {
    bookings: { id: string; name: string; email: string; service: string; status: string; created_at: string }[];
    quotes: { id: string; name: string; email: string; service: string; status: string; created_at: string }[];
    users: { id: string; name: string; email: string; role: string; created_at: string }[];
  };
};

export default function AdminPage() {
  return <AdminShell><Inner /></AdminShell>;
}

function Inner() {
  const { fetchAuthed, isAuthenticated } = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!isAuthenticated) return;
    (async () => {
      try {
        const res = await fetchAuthed("/api/admin/stats");
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) setErr(String(data.error || "failed_to_load"));
        else setStats(data as Stats);
      } catch { setErr("Network error."); }
    })();
  }, [isAuthenticated, fetchAuthed]);

  if (err) return <Alert msg={err} />;
  if (!stats) return <p className="text-sm text-ink-500">Loading stats…</p>;

  return (
    <div>
      <h1 className="h2 text-navy">Overview.</h1>
      <p className="mt-2 text-sm text-ink-500">Live counts across the platform.</p>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat title="Users" value={stats.counts.users} Icon={Users} href="/admin/users" />
        <Stat title="Bookings" value={stats.counts.bookings} hint={stats.counts.pending_bookings ? `${stats.counts.pending_bookings} pending` : undefined} Icon={Calendar} href="/admin/bookings" />
        <Stat title="Quotes" value={stats.counts.quotes} hint={stats.counts.new_quotes ? `${stats.counts.new_quotes} new` : undefined} Icon={ClipboardList} href="/admin/quotes" />
        <Stat title="Vehicles" value={stats.counts.vehicles} Icon={Car} />
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-3">
        <Panel title="Recent users" empty="No users yet." link="/admin/users">
          {stats.recent.users.length === 0 ? null : stats.recent.users.map((u) => (
            <div key={u.id} className="text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-navy truncate">{u.name}</span>
                <span className={`text-[10px] font-black uppercase px-1.5 py-0.5 rounded ${u.role === "admin" ? "bg-navy text-white" : "bg-ink-100 text-ink-700"}`}>{u.role}</span>
              </div>
              <div className="text-xs text-ink-500 truncate">{u.email}</div>
            </div>
          ))}
        </Panel>
        <Panel title="Recent bookings" empty="No bookings yet." link="/admin/bookings">
          {stats.recent.bookings.length === 0 ? null : stats.recent.bookings.map((b) => (
            <div key={b.id} className="text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-navy truncate capitalize">{b.service.replace(/-/g, " ")}</span>
                <span className="text-[10px] font-black uppercase tracking-[0.12em] px-1.5 py-0.5 rounded bg-ink-100 text-ink-700">{b.status}</span>
              </div>
              <div className="text-xs text-ink-500 truncate">{b.name} · {b.email}</div>
            </div>
          ))}
        </Panel>
        <Panel title="Recent quotes" empty="No quotes yet." link="/admin/quotes">
          {stats.recent.quotes.length === 0 ? null : stats.recent.quotes.map((q) => (
            <div key={q.id} className="text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-navy truncate capitalize">{q.service.replace(/-/g, " ")}</span>
                <span className="text-[10px] font-black uppercase tracking-[0.12em] px-1.5 py-0.5 rounded bg-ink-100 text-ink-700">{q.status}</span>
              </div>
              <div className="text-xs text-ink-500 truncate">{q.name} · {q.email}</div>
            </div>
          ))}
        </Panel>
      </div>
    </div>
  );
}

function Stat({ title, value, hint, Icon, href }: { title: string; value: number; hint?: string; Icon: React.ElementType; href?: string }) {
  const inner = (
    <div className="card p-5 h-full hover:border-navy/30 transition">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-500">{title}</span>
        <Icon size={16} className="text-navy" />
      </div>
      <div className="mt-2 font-display text-3xl font-black text-navy">{value}</div>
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

function Alert({ msg }: { msg: string }) {
  return (
    <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
      <AlertCircle size={16} className="shrink-0 mt-0.5" /><span>{msg}</span>
    </div>
  );
}

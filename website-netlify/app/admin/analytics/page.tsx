"use client";
/** Admin analytics — revenue, growth, service usage & pro performance. */
import { useCallback, useEffect, useState } from "react";
import { Loader2, AlertCircle, TrendingUp, Star } from "lucide-react";
import AdminShell from "@/components/admin/AdminShell";
import { ServiceBarChart, StatusDonut, colorForService, colorForStatus } from "@/components/admin/AdminCharts";
import { useAuth } from "@/lib/authContext";

type Analytics = {
  revenue: { total_kobo: number; today_kobo: number; week_kobo: number; month_kobo: number };
  revenue_by_day: { day: string; revenue_kobo: number; jobs: number }[];
  bookings_by_day: { day: string; count: number }[];
  users_by_week: { week: string; count: number }[];
  service_usage: { key: string; value: number }[];
  jobs_by_status: { key: string; value: number }[];
  top_pros: { mechanic_id: number; name: string; email: string; rating: number | null; lifetime_kobo: number; completed_jobs: number }[];
};

const kobo = (n: number) => `₦${(Number(n || 0) / 100).toLocaleString("en-NG", { maximumFractionDigits: 0 })}`;
const titleize = (s: string) => (s || "").replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export default function AdminAnalyticsPage() { return <AdminShell><Inner /></AdminShell>; }

function Inner() {
  const { fetchAuthed, isAuthenticated } = useAuth();
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetchAuthed("/api/admin/analytics");
      const d = await res.json();
      if (!res.ok || !d.ok) throw new Error(d?.error || `HTTP ${res.status}`);
      setData(d as Analytics);
    } catch (e: any) { setError(e?.message || "Failed to load"); }
  }, [fetchAuthed]);

  useEffect(() => { if (isAuthenticated) load(); }, [isAuthenticated, load]);

  if (error) return (
    <div className="mt-4 flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
      <AlertCircle size={16} className="shrink-0 mt-0.5" /><span>{error}</span>
    </div>
  );
  if (!data) return <p className="text-sm text-ink-500 flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Loading analytics…</p>;

  return (
    <>
      <div>
        <h1 className="h2 mt-2 text-navy">Analytics.</h1>
        <p className="mt-2 text-sm text-ink-500">Revenue is the sum of completed-job payments. All figures come live from Postgres.</p>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <RevCard title="Revenue today" value={kobo(data.revenue.today_kobo)} />
        <RevCard title="Last 7 days" value={kobo(data.revenue.week_kobo)} />
        <RevCard title="Last 30 days" value={kobo(data.revenue.month_kobo)} />
        <RevCard title="All-time" value={kobo(data.revenue.total_kobo)} highlight />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <ChartCard title="Daily revenue" badge="last 30 days">
          <DaySeries points={data.revenue_by_day.map((r) => ({ label: r.day, value: r.revenue_kobo }))} format={(v) => kobo(v)} color="#0A2540" />
        </ChartCard>
        <ChartCard title="Daily bookings" badge="last 30 days">
          <DaySeries points={data.bookings_by_day.map((r) => ({ label: r.day, value: r.count }))} format={(v) => String(v)} color="#D03A2D" />
        </ChartCard>
        <ChartCard title="Customer growth" badge="new signups / week">
          <DaySeries points={data.users_by_week.map((r) => ({ label: `wk ${r.week}`, value: r.count }))} format={(v) => String(v)} color="#10B981" />
        </ChartCard>
        <ChartCard title="Jobs by status" badge="donut">
          <StatusDonut data={data.jobs_by_status.map((p) => ({ label: titleize(p.key), value: p.value, color: colorForStatus(p.key) }))} />
        </ChartCard>
        <ChartCard title="Service usage" badge="bookings by service">
          <ServiceBarChart data={data.service_usage.map((p) => ({ label: titleize(p.key), value: p.value, color: colorForService(p.key) }))} />
        </ChartCard>
        <ChartCard title="Top professionals" badge="by lifetime earnings">
          {data.top_pros.length === 0 ? (
            <p className="text-xs text-ink-500">No pro earnings recorded yet.</p>
          ) : (
            <table className="w-full text-xs">
              <thead className="text-ink-500 text-[10px] font-bold uppercase tracking-[0.14em]">
                <tr><th className="text-left pb-2">Pro</th><th className="text-right pb-2">Rating</th><th className="text-right pb-2">Jobs</th><th className="text-right pb-2">Earned</th></tr>
              </thead>
              <tbody>
                {data.top_pros.map((p) => (
                  <tr key={p.mechanic_id} className="border-t border-ink-100">
                    <td className="py-2">
                      <div className="font-bold text-navy">{p.name || `PRO-${p.mechanic_id}`}</div>
                      <div className="text-[10px] text-ink-500">{p.email}</div>
                    </td>
                    <td className="py-2 text-right text-ink-700">{p.rating == null ? "—" : <span className="inline-flex items-center gap-0.5"><Star size={10} className="text-amber-500 fill-amber-500" />{p.rating.toFixed(1)}</span>}</td>
                    <td className="py-2 text-right tabular-nums text-ink-700">{p.completed_jobs}</td>
                    <td className="py-2 text-right font-bold text-navy tabular-nums">{kobo(p.lifetime_kobo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </ChartCard>
      </div>
    </>
  );
}

/** Minimal vertical bar series for date-bucketed values. */
function DaySeries({ points, format, color }: { points: { label: string; value: number }[]; format: (v: number) => string; color: string }) {
  if (!points || points.length === 0) return <p className="text-xs text-ink-500">No data in this window yet.</p>;
  const max = Math.max(...points.map((p) => p.value), 1);
  const total = points.reduce((a, p) => a + p.value, 0);
  return (
    <div>
      <div className="flex items-end gap-[3px] h-32">
        {points.map((p, i) => (
          <div key={i} title={`${p.label}: ${format(p.value)}`}
            className="flex-1 min-w-[4px] rounded-t-[3px] transition-[height] duration-500"
            style={{ height: `${Math.max(3, (p.value / max) * 100)}%`, backgroundColor: color, opacity: p.value === 0 ? 0.15 : 0.9 }} />
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between text-[10px] text-ink-500">
        <span>{points[0].label}</span>
        <span className="font-bold text-navy inline-flex items-center gap-1"><TrendingUp size={10} /> {format(total)} total</span>
        <span>{points[points.length - 1].label}</span>
      </div>
    </div>
  );
}

function RevCard({ title, value, highlight }: { title: string; value: string; highlight?: boolean }) {
  return (
    <div className={`card p-4 ${highlight ? "border-navy/40" : ""}`}>
      <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-500">{title}</div>
      <div className="mt-1 font-display text-2xl font-black text-navy tabular-nums">{value}</div>
    </div>
  );
}

function ChartCard({ title, badge, children }: { title: string; badge?: string; children: React.ReactNode }) {
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-extrabold text-navy uppercase tracking-[0.1em]">{title}</h3>
        {badge && <span className="text-[10px] font-black uppercase tracking-[0.12em] px-1.5 py-0.5 rounded bg-ink-100 text-ink-700">{badge}</span>}
      </div>
      <div className="mt-4">{children}</div>
    </div>
  );
}

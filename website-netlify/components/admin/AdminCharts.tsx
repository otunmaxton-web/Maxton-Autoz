/**
 * Web admin charts — pure inline SVG + Tailwind (no chart library).
 *
 * Mirrors /app/frontend/src/components/AdminCharts.tsx so the website and the
 * mobile admin show the same colours for the same service slugs / statuses.
 *
 * Exposes two primitives:
 *   <ServiceBarChart data=[{label, value, color}]>  horizontal coloured bars
 *   <StatusDonut data=[{label, value, color}]>      donut + legend
 */
"use client";
import React from "react";

export const SERVICE_COLORS: Record<string, string> = {
  mobile_mechanic: "#0A2540",   // navy
  light_duty_tow:  "#F59E0B",   // amber
  heavy_duty_tow:  "#D03A2D",   // ember
  tire_change:     "#10B981",   // emerald
  battery_service: "#0EA5E9",   // sky
  car_rental_fleet:"#8B5CF6",   // violet
  fuel_delivery:   "#E11D48",   // rose
  lockout:         "#06B6D4",   // cyan
  default:         "#5C6B7A",   // ink-500
};
export const STATUS_COLORS: Record<string, string> = {
  pending:     "#F59E0B",
  confirmed:   "#3B82F6",
  in_progress: "#8B5CF6",
  completed:   "#10B981",
  cancelled:   "#E11D48",
  new:         "#F59E0B",
  reviewing:   "#0EA5E9",
  sent:        "#10B981",
  approved:    "#10B981",
  declined:    "#E11D48",
};
export function colorForService(slug: string): string {
  return SERVICE_COLORS[slug] || SERVICE_COLORS.default;
}
export function colorForStatus(status: string): string {
  return STATUS_COLORS[status] || "#5C6B7A";
}

export type ChartDatum = { label: string; value: number; color: string };

export function ServiceBarChart({ data, max }: { data: ChartDatum[]; max?: number }) {
  if (!data || data.length === 0) {
    return <p className="text-xs text-ink-500">No data yet.</p>;
  }
  const top = max ?? Math.max(...data.map((d) => d.value), 1);
  return (
    <ul className="space-y-3">
      {data.map((d, i) => {
        const pct = top === 0 ? 0 : Math.max(0.04, d.value / top);
        return (
          <li key={i} className="space-y-1">
            <div className="flex items-center gap-2">
              <span
                aria-hidden
                className="inline-block h-2.5 w-2.5 rounded-[3px]"
                style={{ backgroundColor: d.color }}
              />
              <span className="flex-1 truncate text-xs font-extrabold text-ink-700 capitalize">{d.label}</span>
              <span className="tabular-nums text-xs font-black text-navy">{d.value}</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-ink-100">
              <div
                className="h-2 rounded-full transition-[width] duration-500 ease-out"
                style={{ width: `${pct * 100}%`, backgroundColor: d.color }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function StatusDonut({
  data, size = 156, stroke = 20,
}: { data: ChartDatum[]; size?: number; stroke?: number }) {
  const total = data.reduce((a, b) => a + b.value, 0);
  const r = (size - stroke) / 2;
  const cx = size / 2, cy = size / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;

  if (total === 0) {
    return (
      <div className="flex items-center justify-center py-6">
        <p className="text-xs text-ink-500">No data yet.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg width={size} height={size} role="img" aria-label="Status breakdown donut">
        <g transform={`rotate(-90 ${cx} ${cy})`}>
          <circle cx={cx} cy={cy} r={r} stroke="#E2E6EC" strokeWidth={stroke} fill="transparent" />
          {data.map((d, i) => {
            const dash = (d.value / total) * c;
            const seg = (
              <circle
                key={i}
                cx={cx} cy={cy} r={r}
                stroke={d.color}
                strokeWidth={stroke}
                strokeDasharray={`${dash} ${c - dash}`}
                strokeDashoffset={-offset}
                fill="transparent"
                strokeLinecap="butt"
              />
            );
            offset += dash;
            return seg;
          })}
        </g>
        <text x={cx} y={cy + 2} textAnchor="middle" fontSize={22} fontWeight={900} fill="#0A2540">{total}</text>
        <text x={cx} y={cy + 20} textAnchor="middle" fontSize={10} fontWeight={700} fill="#5C6B7A">TOTAL</text>
      </svg>
      <ul className="flex-1 space-y-2 min-w-[140px]">
        {data.map((d, i) => (
          <li key={i} className="flex items-center gap-2">
            <span
              aria-hidden
              className="inline-block h-2.5 w-2.5 rounded-[3px]"
              style={{ backgroundColor: d.color }}
            />
            <span className="flex-1 truncate text-xs font-extrabold text-ink-700 capitalize">{d.label}</span>
            <span className="tabular-nums text-xs font-black text-navy">{d.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  High-level wrapper: same layout & copy as the mobile dashboard.   */
/* ------------------------------------------------------------------ */
export type Breakdowns = {
  bookings_by_service: { key: string; value: number }[];
  bookings_by_status:  { key: string; value: number }[];
  quotes_by_service:   { key: string; value: number }[];
  quotes_by_status:    { key: string; value: number }[];
  users_by_role:       { key: string; value: number }[];
};
function titleize(s: string) {
  return (s || "").replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function DashboardCharts({ breakdowns }: { breakdowns?: Breakdowns }) {
  if (!breakdowns) return null;

  const bookingsService = breakdowns.bookings_by_service.map((p) => ({
    label: titleize(p.key), value: p.value, color: colorForService(p.key),
  }));
  const quotesService = breakdowns.quotes_by_service.map((p) => ({
    label: titleize(p.key), value: p.value, color: colorForService(p.key),
  }));
  const bookingsStatus = breakdowns.bookings_by_status.map((p) => ({
    label: titleize(p.key), value: p.value, color: colorForStatus(p.key),
  }));
  const quotesStatus = breakdowns.quotes_by_status.map((p) => ({
    label: titleize(p.key), value: p.value, color: colorForStatus(p.key),
  }));

  const empty =
    bookingsService.length === 0 && quotesService.length === 0 &&
    bookingsStatus.length === 0 && quotesStatus.length === 0;

  if (empty) {
    return (
      <div className="card p-5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-navy uppercase tracking-[0.1em]">Service breakdown</h3>
          <span className="text-[10px] font-black uppercase tracking-[0.12em] px-1.5 py-0.5 rounded bg-ink-100 text-ink-700">charts</span>
        </div>
        <p className="mt-3 text-xs text-ink-500">
          Charts appear once you have some bookings or quotes. Each service is color-coded so you can spot demand at a glance.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <ChartCard title="Bookings by service" badge="color-coded">
        <ServiceBarChart data={bookingsService} />
      </ChartCard>
      <ChartCard title="Bookings by status" badge="donut">
        <StatusDonut data={bookingsStatus} />
      </ChartCard>
      <ChartCard title="Quotes by service" badge="color-coded">
        <ServiceBarChart data={quotesService} />
      </ChartCard>
      <ChartCard title="Quotes by status" badge="donut">
        <StatusDonut data={quotesStatus} />
      </ChartCard>
    </div>
  );
}

function ChartCard({ title, badge, children }: { title: string; badge?: string; children: React.ReactNode }) {
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-extrabold text-navy uppercase tracking-[0.1em]">{title}</h3>
        {badge && (
          <span className="text-[10px] font-black uppercase tracking-[0.12em] px-1.5 py-0.5 rounded bg-ink-100 text-ink-700">
            {badge}
          </span>
        )}
      </div>
      <div className="mt-4">{children}</div>
    </div>
  );
}

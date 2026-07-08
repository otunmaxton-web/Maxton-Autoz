"use client";
/**
 * Admin — Full Dispatch Flow for a single booking.
 *
 * Renders the complete customer → pro workflow so admins can watch it live:
 *   1. Step timeline (Requested → Offered → Accepted → En route → Started → Completed)
 *   2. OpenStreetMap iframe with pickup + assigned pro pins (free, no key needed)
 *   3. Customer + vehicle + booking fields panel
 *   4. Assigned pro card (name, phone, rating, live status)
 *   5. Full offer history (every mechanic who received this dispatch)
 *
 * Polls /api/admin/bookings/:id/flow every 10 seconds until real-time
 * WebSockets are wired.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, MapPin, Phone, Mail, User, Clock, Package, Car, CheckCircle2, Circle, AlertCircle, RefreshCw, Star, Radio, Route } from "lucide-react";
import AdminShell from "@/components/admin/AdminShell";
import { useAuth } from "@/lib/authContext";

type TimelineEvent = {
  key: string;
  label: string;
  at: string | null;
  done: boolean;
  actor?: string;
  meta?: string;
};

type BookingFlow = {
  ok: boolean;
  booking: {
    id: string; _id: string; status: string; service: string;
    customer: { name: string; email: string; phone: string; user_id: string | null };
    vehicle: { make: string; model: string; year: string; display: string };
    pickup: { lat: number | null; lng: number | null; address: string; location_text: string };
    notes: string; preferred_date: string; preferred_time: string;
    created_at: string | null; updated_at: string | null;
    booking_fields: Record<string, string>;
    source: string;
  };
  assigned_pro: null | {
    mechanic_id: number; name: string; email: string; phone: string;
    rating: number | null; online: boolean; status: string;
    lat: number | null; lng: number | null; last_seen_at: string | null;
    current_job_status: string; current_job_id: number;
  };
  dispatch: { distance_km: number | null; eta_min: number | null; total_offers: number };
  timeline: TimelineEvent[];
  offer_history: Array<{
    job_id: number; mechanic_id: number; mechanic_name: string; status: string;
    offered_at: string | null; accepted_at: string | null; started_at: string | null;
    completed_at: string | null; cancelled_at: string | null; cancel_reason: string | null;
  }>;
  server_time: string;
};

const STATUS_COLOR: Record<string, string> = {
  pending: "text-amber-700 bg-amber-100",
  confirmed: "text-emerald-700 bg-emerald-100",
  in_progress: "text-sky-800 bg-sky-100",
  completed: "text-ink-700 bg-ink-100",
  cancelled: "text-rose-700 bg-rose-100",
  offered: "text-amber-700 bg-amber-100",
  accepted: "text-emerald-700 bg-emerald-100",
  en_route: "text-sky-800 bg-sky-100",
  started: "text-indigo-700 bg-indigo-100",
  declined: "text-rose-700 bg-rose-100",
};

function fmtTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleString("en-NG", { hour12: false, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}
function relTime(iso: string | null): string {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.round(diff / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

export default function AdminBookingFlowPage() {
  return <AdminShell><Inner /></AdminShell>;
}

function Inner() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { fetchAuthed, isAuthenticated } = useAuth();
  const [data, setData] = useState<BookingFlow | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [live, setLive] = useState(true);

  const bookingId = params?.id;

  const load = useCallback(async () => {
    if (!bookingId) return;
    setErr("");
    try {
      const res = await fetchAuthed(`/api/admin/bookings/${bookingId}/flow`);
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.ok) {
        setErr(String(j.error || "failed_to_load"));
      } else {
        setData(j);
        setLastUpdated(new Date());
      }
    } catch {
      setErr("Network error.");
    } finally {
      setLoading(false);
    }
  }, [bookingId, fetchAuthed]);

  useEffect(() => {
    if (isAuthenticated) load();
  }, [isAuthenticated, load]);

  // 10s polling loop (pauseable via `live` toggle)
  useEffect(() => {
    if (!isAuthenticated || !live) return;
    const t = setInterval(() => load(), 10_000);
    return () => clearInterval(t);
  }, [isAuthenticated, live, load]);

  // Build OSM embed URL — center on pickup, mark both pickup + pro when known.
  const osmSrc = useMemo(() => {
    if (!data) return null;
    const pickupLat = data.booking.pickup.lat;
    const pickupLng = data.booking.pickup.lng;
    const proLat = data.assigned_pro?.lat ?? null;
    const proLng = data.assigned_pro?.lng ?? null;
    if (pickupLat === null || pickupLng === null) return null;
    // Bounding box: expand around the pickup pin (± 0.03° ~ 3 km)
    let minLat = pickupLat - 0.015, maxLat = pickupLat + 0.015;
    let minLng = pickupLng - 0.015, maxLng = pickupLng + 0.015;
    if (proLat !== null && proLng !== null) {
      minLat = Math.min(minLat, proLat - 0.005);
      maxLat = Math.max(maxLat, proLat + 0.005);
      minLng = Math.min(minLng, proLng - 0.005);
      maxLng = Math.max(maxLng, proLng + 0.005);
    }
    // OSM embed only supports one marker via ?marker= — we'll draw the pro
    // marker as an overlay <div> on top, and use OSM for the pickup marker.
    return `https://www.openstreetmap.org/export/embed.html?bbox=${minLng},${minLat},${maxLng},${maxLat}&layer=mapnik&marker=${pickupLat},${pickupLng}`;
  }, [data]);

  if (loading && !data) {
    return (
      <div className="py-20 text-center text-sm text-ink-500">Loading dispatch flow…</div>
    );
  }
  if (err && !data) {
    return (
      <div className="mt-6 flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-700">
        <AlertCircle size={16} className="shrink-0 mt-0.5" />
        <div>
          <div className="font-bold">Could not load booking</div>
          <div>{err}</div>
          <Link href="/admin/bookings" className="mt-2 inline-block underline text-navy">Back to bookings</Link>
        </div>
      </div>
    );
  }
  if (!data) return null;

  const b = data.booking;
  const pro = data.assigned_pro;

  return (
    <div>
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button onClick={() => router.push("/admin/bookings")} className="btn-secondary flex items-center gap-1.5 px-3 py-2 text-xs">
            <ArrowLeft size={14} /> Bookings
          </button>
          <div>
            <h1 className="h2 text-navy leading-none">Dispatch flow.</h1>
            <p className="mt-1 text-xs text-ink-500">Booking <span className="font-bold text-navy">#{b.id}</span> · {relTime(b.created_at)}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setLive((v) => !v)}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-black uppercase tracking-[0.14em] ${live ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-ink-50 border-ink-200 text-ink-500"}`}>
            <span className={`inline-block h-1.5 w-1.5 rounded-full ${live ? "bg-emerald-500 animate-pulse" : "bg-ink-400"}`} />
            {live ? "Live" : "Paused"}
          </button>
          <button onClick={() => load()} className="btn-secondary flex items-center gap-1.5 px-3 py-1.5 text-xs">
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
      </div>
      {lastUpdated && (
        <p className="mt-1 text-[10px] text-ink-400">Last updated {relTime(lastUpdated.toISOString())} · Auto-polls every 10s</p>
      )}

      {/* Status bar */}
      <div className="mt-6 flex flex-wrap gap-2 items-center">
        <span className={`text-[10px] font-black uppercase tracking-[0.14em] px-2.5 py-1 rounded-full ${STATUS_COLOR[b.status] || "bg-ink-100 text-ink-700"}`}>{b.status.replace("_", " ")}</span>
        <span className="text-[11px] text-ink-500"><Package size={11} className="inline mr-1" />{b.service}</span>
        {b.vehicle.display && <span className="text-[11px] text-ink-500"><Car size={11} className="inline mr-1" />{b.vehicle.display}</span>}
      </div>

      {/* 2-col grid: [Timeline+Details] | [Map+ProCard] */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* LEFT: Timeline + Panels */}
        <div className="space-y-6">
          {/* Timeline */}
          <div className="card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black uppercase tracking-[0.14em] text-navy flex items-center gap-2"><Route size={14} /> Timeline</h2>
              <span className="text-[10px] text-ink-500">{data.dispatch.total_offers} offer{data.dispatch.total_offers === 1 ? "" : "s"}</span>
            </div>
            <ol className="mt-4 relative border-l border-ink-200 space-y-4 pl-6">
              {data.timeline.map((ev) => (
                <li key={ev.key} className="relative">
                  <span className="absolute -left-[35px] top-0 grid place-items-center h-6 w-6 rounded-full bg-white border-2" style={{ borderColor: ev.done ? "#059669" : "#CBD5E1" }}>
                    {ev.done
                      ? <CheckCircle2 size={16} className="text-emerald-600" />
                      : <Circle size={16} className="text-ink-300" />}
                  </span>
                  <div>
                    <div className={`text-sm font-bold ${ev.done ? "text-navy" : "text-ink-400"}`}>{ev.label}</div>
                    <div className="text-[10px] text-ink-500 mt-0.5">
                      {ev.at ? <>{fmtTime(ev.at)} <span className="text-ink-400">· {relTime(ev.at)}</span></> : "Pending"}
                      {ev.actor ? <> · <span className="font-bold text-navy">{ev.actor}</span></> : null}
                    </div>
                    {ev.meta ? <div className="text-[10px] text-ink-500 mt-0.5">{ev.meta}</div> : null}
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* Customer + Booking details */}
          <div className="card p-5">
            <h2 className="text-sm font-black uppercase tracking-[0.14em] text-navy flex items-center gap-2"><User size={14} /> Customer</h2>
            <div className="mt-3 space-y-1.5">
              <Row icon={<User size={11} />} label={b.customer.name || "Anon"} />
              {b.customer.email && <Row icon={<Mail size={11} />} label={b.customer.email} />}
              {b.customer.phone && <Row icon={<Phone size={11} />} label={b.customer.phone} />}
              <Row icon={<Clock size={11} />} label={`Requested ${b.preferred_date || "ASAP"} ${b.preferred_time || ""}`.trim()} />
              <Row icon={<MapPin size={11} />} label={b.pickup.address || b.pickup.location_text || "No address given"} />
            </div>
            {b.notes && (
              <div className="mt-3 rounded-xl bg-ink-50 border border-ink-200 p-3 text-xs text-ink-700 italic">
                “{b.notes}”
              </div>
            )}
            {Object.keys(b.booking_fields || {}).length > 0 && (
              <div className="mt-3">
                <div className="text-[10px] font-black uppercase tracking-[0.14em] text-ink-500 mb-1.5">Service details</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {Object.entries(b.booking_fields).map(([k, v]) => (
                    <div key={k} className="rounded-lg bg-ink-50 border border-ink-200 px-2.5 py-1.5">
                      <div className="text-[9px] font-black uppercase tracking-[0.1em] text-ink-500">{k.replace(/_/g, " ")}</div>
                      <div className="text-[11px] font-bold text-navy truncate">{String(v)}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Offer history */}
          {data.offer_history.length > 0 && (
            <div className="card p-5">
              <h2 className="text-sm font-black uppercase tracking-[0.14em] text-navy flex items-center gap-2"><Radio size={14} /> Dispatch history</h2>
              <div className="mt-3 space-y-2">
                {data.offer_history.map((j) => (
                  <div key={j.job_id} className="flex items-center gap-2 rounded-lg bg-ink-50 border border-ink-200 px-3 py-2">
                    <span className={`text-[9px] font-black uppercase tracking-[0.1em] px-1.5 py-0.5 rounded ${STATUS_COLOR[j.status] || "bg-ink-100 text-ink-700"}`}>{j.status}</span>
                    <span className="text-xs font-bold text-navy truncate flex-1">{j.mechanic_name}</span>
                    <span className="text-[10px] text-ink-500 shrink-0">{relTime(j.offered_at)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT: Map + Pro card */}
        <div className="space-y-6">
          {/* Map */}
          <div className="card overflow-hidden">
            <div className="p-4 pb-3">
              <h2 className="text-sm font-black uppercase tracking-[0.14em] text-navy flex items-center gap-2"><MapPin size={14} /> Live location</h2>
              {data.dispatch.distance_km !== null && (
                <p className="mt-1 text-[11px] text-ink-500">
                  <span className="font-bold text-navy">{data.dispatch.distance_km} km</span> apart · ETA ~<span className="font-bold text-navy">{data.dispatch.eta_min} min</span> (30 km/h avg)
                </p>
              )}
            </div>
            <div className="relative w-full" style={{ aspectRatio: "16/10" }}>
              {osmSrc ? (
                <iframe title="Dispatch map" src={osmSrc} className="absolute inset-0 w-full h-full border-0" loading="lazy" />
              ) : (
                <div className="absolute inset-0 grid place-items-center bg-ink-50 text-center px-6">
                  <div>
                    <MapPin size={28} className="mx-auto text-ink-300" />
                    <p className="mt-2 text-xs text-ink-500 font-bold">No pickup coordinates on this booking</p>
                    <p className="text-[10px] text-ink-400">Map will render once the customer sends lat/lng.</p>
                  </div>
                </div>
              )}
              {/* Legend overlay */}
              {osmSrc && (
                <div className="absolute bottom-2 left-2 rounded-lg bg-white/95 border border-ink-200 px-2.5 py-1.5 text-[10px] font-bold flex items-center gap-3 shadow">
                  <span className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-full bg-rose-500" /> Pickup</span>
                  {pro?.lat !== null && pro?.lat !== undefined && <span className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-full bg-emerald-500" /> Pro</span>}
                </div>
              )}
            </div>
            {pro?.lat !== null && pro?.lat !== undefined && (
              <div className="p-4 pt-3 flex items-center gap-2 text-[10px] text-ink-500 border-t border-ink-200">
                <span className="font-bold text-navy">Pro coords:</span> {pro.lat?.toFixed(5)}, {pro.lng?.toFixed(5)}
                {pro.last_seen_at && <span className="ml-auto">last seen {relTime(pro.last_seen_at)}</span>}
              </div>
            )}
          </div>

          {/* Assigned pro card */}
          <div className="card p-5">
            <h2 className="text-sm font-black uppercase tracking-[0.14em] text-navy flex items-center gap-2"><User size={14} /> Assigned pro</h2>
            {pro ? (
              <div className="mt-3">
                <div className="flex items-center gap-3">
                  <div className="grid place-items-center h-11 w-11 rounded-full bg-navy text-white font-black">
                    {pro.name?.[0]?.toUpperCase() || "P"}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <div className="font-black text-navy truncate">{pro.name}</div>
                      <span className={`h-2 w-2 rounded-full ${pro.online ? "bg-emerald-500 animate-pulse" : "bg-ink-300"}`} />
                    </div>
                    <div className="text-[11px] text-ink-500 flex items-center gap-2">
                      <span className={`text-[9px] font-black uppercase tracking-[0.1em] px-1.5 py-0.5 rounded ${STATUS_COLOR[pro.current_job_status] || "bg-ink-100 text-ink-700"}`}>{pro.current_job_status}</span>
                      {pro.rating !== null && (
                        <span className="flex items-center gap-0.5"><Star size={10} className="fill-amber-500 text-amber-500" /> {pro.rating?.toFixed(1)}</span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="mt-3 space-y-1.5">
                  {pro.phone && <Row icon={<Phone size={11} />} label={pro.phone} link={`tel:${pro.phone}`} />}
                  {pro.email && <Row icon={<Mail size={11} />} label={pro.email} link={`mailto:${pro.email}`} />}
                </div>
              </div>
            ) : (
              <div className="mt-3 rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-800 flex items-start gap-2">
                <AlertCircle size={14} className="shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">Awaiting dispatch</div>
                  <div className="text-xs mt-0.5">No pro has been offered this booking yet. Head to <Link href="/admin" className="underline">Overview</Link> or the dispatcher queue to assign one.</div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ icon, label, link }: { icon: React.ReactNode; label: string; link?: string }) {
  const inner = (
    <span className="flex items-center gap-2 text-xs text-ink-700">
      <span className="text-ink-400">{icon}</span>
      <span className="truncate">{label}</span>
    </span>
  );
  return link ? <a href={link} className="block hover:text-navy">{inner}</a> : inner;
}

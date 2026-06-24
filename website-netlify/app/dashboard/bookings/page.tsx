"use client";
import Link from "next/link";
import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Calendar, MapPin, AlertCircle, ChevronLeft, Clock } from "lucide-react";
import { useAuth, authErrorMessage } from "@/lib/authContext";

type Booking = {
  id: string;
  service: string;
  vehicle: string;
  preferred_date: string;
  preferred_time: string;
  location: string;
  notes: string;
  status: string;
  created_at: string;
  is_owned: boolean;
};

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  confirmed: "bg-emerald-100 text-emerald-700",
  in_progress: "bg-sky-100 text-sky-800",
  completed: "bg-ink-100 text-ink-700",
  cancelled: "bg-rose-100 text-rose-700",
};

export default function BookingsPage() {
  const router = useRouter();
  const { isLoading, isAuthenticated, fetchAuthed } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  useEffect(() => { if (!isLoading && !isAuthenticated) router.replace("/login?redirect=/dashboard/bookings"); }, [isLoading, isAuthenticated, router]);

  const load = useCallback(async () => {
    setLoading(true); setErr("");
    try {
      const res = await fetchAuthed("/api/bookings/mine");
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) setErr(authErrorMessage(String(data.error || "")));
      else setBookings(data.bookings || []);
    } catch { setErr("Network error."); }
    finally { setLoading(false); }
  }, [fetchAuthed]);

  useEffect(() => { if (isAuthenticated) load(); }, [isAuthenticated, load]);

  if (isLoading || !isAuthenticated) {
    return <section className="section bg-ink-50"><div className="container-page"><p className="text-sm text-ink-500">Loading…</p></div></section>;
  }

  return (
    <section className="section bg-ink-50 min-h-[80vh]">
      <div className="container-page max-w-5xl">
        <Crumbs current="My bookings" />
        <div className="mt-6 flex items-end justify-between gap-4 flex-wrap">
          <div>
            <span className="eyebrow">• Dashboard</span>
            <h1 className="h2 mt-2 text-navy">My bookings.</h1>
            <p className="mt-2 text-sm text-ink-500">Services you&rsquo;ve booked through Maxton.</p>
          </div>
          <Link href="/book" className="btn-primary"><Calendar size={14} /> Book service</Link>
        </div>

        {err && (
          <div className="mt-6 flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
            <AlertCircle size={16} className="shrink-0 mt-0.5" /><span>{err}</span>
          </div>
        )}

        <div className="mt-8 space-y-3">
          {loading ? (
            <p className="text-sm text-ink-500">Loading bookings…</p>
          ) : bookings.length === 0 ? (
            <div className="card p-8 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-navy/5 text-navy"><Calendar size={28} /></div>
              <h3 className="h3 mt-4 text-navy">No bookings yet.</h3>
              <p className="mt-2 text-sm text-ink-500">When you book a service, it&rsquo;ll show up here with live status updates.</p>
              <Link href="/book" className="btn-primary inline-flex mt-5">Book your first service</Link>
            </div>
          ) : (
            bookings.map((b) => (
              <div key={b.id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-base font-extrabold text-navy capitalize">{b.service.replace(/-/g, " ")}</span>
                      <span className={`text-[10px] font-black uppercase tracking-[0.14em] px-2 py-0.5 rounded-full ${STATUS_STYLE[b.status] || "bg-ink-100 text-ink-700"}`}>{b.status.replace("_", " ")}</span>
                      {!b.is_owned && <span className="text-[10px] font-bold uppercase tracking-[0.14em] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">Guest — link to account</span>}
                    </div>
                    <div className="mt-1 text-xs text-ink-500 flex items-center gap-3 flex-wrap">
                      <span className="flex items-center gap-1"><Calendar size={12} />{b.preferred_date} <Clock size={12} />{b.preferred_time}</span>
                      <span className="flex items-center gap-1"><MapPin size={12} />{b.location}</span>
                    </div>
                    {b.vehicle && <div className="mt-2 text-xs text-ink-500">Vehicle: <span className="font-bold text-navy">{b.vehicle}</span></div>}
                    {b.notes && <p className="mt-2 text-xs text-ink-500 line-clamp-2">{b.notes}</p>}
                  </div>
                  <div className="text-[11px] font-bold text-ink-500">#{b.id}</div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}

function Crumbs({ current }: { current: string }) {
  return (
    <nav className="flex items-center gap-1.5 text-[12px] font-semibold text-ink-500">
      <Link href="/dashboard" className="hover:text-navy inline-flex items-center gap-1"><ChevronLeft size={12} /> Dashboard</Link>
      <span className="text-ink-300">/</span>
      <span className="text-navy">{current}</span>
    </nav>
  );
}

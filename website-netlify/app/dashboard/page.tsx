"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Calendar, Car, ClipboardList, LogOut, Shield, MapPin, ArrowRight, Trash2 } from "lucide-react";
import { useAuth } from "@/lib/authContext";

export default function DashboardPage() {
  const router = useRouter();
  const { user, isLoading, isAuthenticated, logout, fetchAuthed } = useAuth();
  const [counts, setCounts] = useState<{ vehicles: number; bookings: number; quotes: number } | null>(null);

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) { router.replace("/login?redirect=/dashboard"); return; }
    if (user?.must_change_password) router.replace("/change-password?forced=1");
    // Pros never see the customer dashboard — they get their own surface.
    if (user?.role === "mechanic") { router.replace("/pro/dashboard"); return; }
  }, [isLoading, isAuthenticated, user, router]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let alive = true;
    (async () => {
      try {
        const [v, b, q] = await Promise.all([
          fetchAuthed("/api/vehicles"),
          fetchAuthed("/api/bookings/mine"),
          fetchAuthed("/api/quotes/mine"),
        ]);
        const [vd, bd, qd] = await Promise.all([v.json().catch(() => ({})), b.json().catch(() => ({})), q.json().catch(() => ({}))]);
        if (alive) {
          setCounts({
            vehicles: Array.isArray(vd.vehicles) ? vd.vehicles.length : 0,
            bookings: Array.isArray(bd.bookings) ? bd.bookings.length : 0,
            quotes: Array.isArray(qd.quotes) ? qd.quotes.length : 0,
          });
        }
      } catch {
        if (alive) setCounts({ vehicles: 0, bookings: 0, quotes: 0 });
      }
    })();
    return () => { alive = false; };
  }, [isAuthenticated, fetchAuthed]);

  if (isLoading || !user) {
    return (
      <section className="section bg-ink-50 min-h-[60vh]">
        <div className="container-page"><p className="text-sm text-ink-500">Loading dashboard…</p></div>
      </section>
    );
  }

  function doLogout() {
    logout();
    router.replace("/");
  }

  return (
    <section className="section bg-ink-50 min-h-[80vh]">
      <div className="container-page">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <span className="eyebrow">• Account</span>
            <h1 className="h2 mt-2 text-navy">Welcome, {user.name.split(" ")[0]}.</h1>
            <p className="mt-2 text-sm text-ink-500">
              {user.email} · {user.role === "admin" ? "Administrator" : "Customer"}
            </p>
          </div>
          <div className="flex gap-2">
            {user.role === "admin" && (
              <Link href="/admin" className="btn-ghost"><Shield size={14} /> Admin</Link>
            )}
            <button onClick={doLogout} className="btn-ghost"><LogOut size={14} /> Sign out</button>
          </div>
        </div>

        {/* Quick actions */}
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          <ActionCard href="/book" Icon={Calendar} title="Book a service" desc="Pick a date, time and verified pro." />
          <ActionCard href="/quote" Icon={ClipboardList} title="Get a quote" desc="Send details + photos, get pricing back." />
          <ActionCard href="/#services" Icon={Car} title="Explore services" desc="Twelve professional services available." />
        </div>

        {/* Stat cards */}
        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          <StatCard
            title="My vehicles"
            count={counts?.vehicles}
            Icon={Car}
            empty="You haven’t added a vehicle yet."
            cta={{ label: counts?.vehicles ? "Manage" : "Add vehicle", href: "/dashboard/vehicles" }}
          />
          <StatCard
            title="Bookings"
            count={counts?.bookings}
            Icon={Calendar}
            empty="No bookings yet. Try booking a service."
            cta={{ label: counts?.bookings ? "View all" : "Book service", href: counts?.bookings ? "/dashboard/bookings" : "/book" }}
          />
          <StatCard
            title="Quote requests"
            count={counts?.quotes}
            Icon={ClipboardList}
            empty="No quote requests yet."
            cta={{ label: counts?.quotes ? "Track quotes" : "Get a quote", href: counts?.quotes ? "/dashboard/quotes" : "/quote" }}
          />
        </div>

        <div className="mt-10 rounded-3xl bg-navy text-white p-6 md:p-8 flex flex-wrap items-center gap-6 justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/70">Need help now?</div>
            <div className="mt-1 font-display text-2xl font-extrabold">24/7 dispatch line</div>
            <div className="mt-1 text-sm text-white/70 flex items-center gap-1.5"><MapPin size={12} /> Lagos, Nigeria</div>
          </div>
          <a href="tel:+2348109964986" className="inline-flex items-center gap-2 rounded-full bg-gold px-5 py-3 text-sm font-bold text-navy">+234 810 996 4986 <ArrowRight size={14} /></a>
        </div>

        {/* Become a Pro CTA — visible for all authenticated customers.
            The link routes to /pro/dashboard which either surfaces the
            in-progress onboarding step or the pro's approved status. */}
        <div className="mt-8 card p-6 md:p-7 bg-gradient-to-br from-navy to-navy/90 text-white border-navy">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex-1 min-w-[240px]">
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-gold">• Earn with Maxton</span>
              <h3 className="mt-1 font-display text-2xl font-black">Become a Pro</h3>
              <p className="mt-2 text-sm text-white/75 max-w-md">Apply to join Nigeria&apos;s fastest-growing mobile mechanic network. Receive jobs from customers near you and cash out fast.</p>
            </div>
            <Link
              href="/pro/dashboard"
              className="inline-flex items-center gap-2 rounded-full bg-gold text-navy px-5 py-3 text-sm font-bold hover:opacity-90"
            >
              Apply now <ArrowRight size={14} />
            </Link>
          </div>
        </div>

        {/* Account settings ── delete account (Google Play + Apple 5.1.1(v)) */}
        <div className="mt-10 card p-6 md:p-7 border-red-200">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <span className="eyebrow">• Account settings</span>
              <h3 className="mt-1 font-display text-xl font-black text-navy">Delete your account</h3>
              <p className="mt-2 text-sm text-ink-500 max-w-md">
                Permanently remove your profile, saved vehicles and mechanic data. Past bookings are anonymised. This cannot be undone.
              </p>
            </div>
            <Link
              href="/delete-account"
              className="inline-flex items-center gap-2 rounded-full border border-red-300 bg-white text-red-700 px-5 py-3 text-sm font-bold hover:bg-red-50"
            >
              <Trash2 size={14} /> Delete account
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function ActionCard({ href, Icon, title, desc }: { href: string; Icon: React.ElementType; title: string; desc: string }) {
  return (
    <Link href={href} className="card p-5 hover:border-navy/30 transition group">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy text-white"><Icon size={18} /></div>
      <div className="mt-4 flex items-center gap-1.5 text-base font-extrabold text-navy">
        {title} <ArrowRight size={14} className="transition group-hover:translate-x-0.5" />
      </div>
      <p className="mt-1 text-sm text-ink-500">{desc}</p>
    </Link>
  );
}

function StatCard({ title, count, Icon, empty, cta }: { title: string; count: number | undefined; Icon: React.ElementType; empty: string; cta: { label: string; href: string } }) {
  const loading = typeof count === "undefined";
  const isEmpty = !loading && count === 0;
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-extrabold text-navy uppercase tracking-[0.1em]">{title}</h3>
        <Link href={cta.href} className="text-[11px] font-bold text-navy underline underline-offset-2">{cta.label}</Link>
      </div>
      <div className="mt-5 flex items-center gap-4">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-navy/5 text-navy"><Icon size={22} /></div>
        <div>
          <div className="font-display text-4xl font-black tracking-tight text-navy">{loading ? "—" : count}</div>
          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-500">
            {loading ? "Loading…" : count === 1 ? "record" : "records"}
          </div>
        </div>
      </div>
      {isEmpty && <p className="mt-4 text-xs text-ink-500">{empty}</p>}
    </div>
  );
}

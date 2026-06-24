"use client";
import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Calendar, Car, ClipboardList, LogOut, Shield, MapPin, ArrowRight } from "lucide-react";
import { useAuth } from "@/lib/authContext";

export default function DashboardPage() {
  const router = useRouter();
  const { user, isLoading, isAuthenticated, logout } = useAuth();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace("/login?redirect=/dashboard");
  }, [isLoading, isAuthenticated, router]);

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
        {/* Header */}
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

        {/* Lists */}
        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          <DashCard title="My vehicles" empty="You haven’t added a vehicle yet." cta={{ label: "Add vehicle", href: "/dashboard/vehicles" }}>
            <Empty Icon={Car} />
          </DashCard>
          <DashCard title="Upcoming bookings" empty="No bookings yet. Try booking a service." cta={{ label: "View all", href: "/dashboard/bookings" }}>
            <Empty Icon={Calendar} />
          </DashCard>
          <DashCard title="Quote requests" empty="No quote requests yet." cta={{ label: "Track quotes", href: "/dashboard/quotes" }}>
            <Empty Icon={ClipboardList} />
          </DashCard>
        </div>

        {/* Help banner */}
        <div className="mt-10 rounded-3xl bg-navy text-white p-6 md:p-8 flex flex-wrap items-center gap-6 justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/70">Need help now?</div>
            <div className="mt-1 font-display text-2xl font-extrabold">24/7 dispatch line</div>
            <div className="mt-1 text-sm text-white/70 flex items-center gap-1.5"><MapPin size={12} /> Lagos, Nigeria</div>
          </div>
          <a href="tel:+2348109964986" className="inline-flex items-center gap-2 rounded-full bg-gold px-5 py-3 text-sm font-bold text-navy">+234 810 996 4986 <ArrowRight size={14} /></a>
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

function DashCard({ title, empty, cta, children }: { title: string; empty: string; cta: { label: string; href: string }; children: React.ReactNode }) {
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-extrabold text-navy uppercase tracking-[0.1em]">{title}</h3>
        <Link href={cta.href} className="text-[11px] font-bold text-navy underline underline-offset-2">{cta.label}</Link>
      </div>
      <div className="mt-4">{children}</div>
      <p className="mt-4 text-xs text-ink-500">{empty}</p>
    </div>
  );
}

function Empty({ Icon }: { Icon: React.ElementType }) {
  return (
    <div className="flex items-center justify-center h-24 rounded-2xl bg-ink-50 border border-dashed border-ink-200 text-ink-400">
      <Icon size={28} />
    </div>
  );
}

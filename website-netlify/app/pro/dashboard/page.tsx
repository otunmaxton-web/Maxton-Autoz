"use client";
/**
 * /pro/dashboard — lightweight web landing for authenticated pros.
 *
 * The Pro Dashboard proper lives in the mobile app (/(provider) tab group
 * on iOS + Android). On web we show the pro's status + a deep link to open
 * the app / continue onboarding.
 */
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, Briefcase, Smartphone, ArrowRight } from "lucide-react";
import { useAuth } from "@/lib/authContext";

function fmt(n: number) { return `₦${(Number(n||0)/100).toLocaleString("en-NG")}`; }

export default function ProDashboardPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading, user, fetchAuthed } = useAuth();
  const [me, setMe] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) { router.replace("/login?redirect=/pro/dashboard"); return; }
    // Only mechanics may view the Pro dashboard. Everyone else goes to the
    // customer dashboard (admins have their own /admin surface).
    if (user && user.role !== "mechanic") {
      router.replace(user.role === "admin" ? "/admin" : "/dashboard");
      return;
    }
    (async () => {
      try {
        const r = await fetchAuthed("/api/pro/me");
        const d = await r.json();
        if (d.ok) setMe(d);
      } finally { setLoading(false); }
    })();
  }, [isAuthenticated, isLoading, user, router, fetchAuthed]);

  if (isLoading || loading || !user || user.role !== "mechanic") return (
    <section className="section bg-ink-50 min-h-[60vh]"><div className="container-page"><Loader2 className="animate-spin text-navy" /></div></section>
  );

  const status = me?.pro?.status || "pending";
  const isApproved = status === "approved";
  const step = me?.profile?.onboarding_step ?? 0;

  return (
    <section className="section bg-ink-50 min-h-[70vh]">
      <div className="container-page max-w-3xl">
        <span className="eyebrow">• Pro dashboard</span>
        <h1 className="h2 mt-2 text-navy">Welcome, {me?.pro?.name?.split(" ")[0] || "Pro"}.</h1>

        {/* Status card */}
        <div className="mt-8 card p-6 flex items-start gap-4">
          <div className={`h-12 w-12 rounded-full flex items-center justify-center shrink-0 ${isApproved ? "bg-emerald-100 text-emerald-700" : status === "rejected" || status === "suspended" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}`}>
            <Briefcase size={22} />
          </div>
          <div className="flex-1">
            <div className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-500">Application status</div>
            <div className="mt-1 font-display text-2xl font-black text-navy uppercase">{status}</div>
            {status === "pending" && step < 6 && (
              <p className="mt-2 text-sm text-ink-700">Complete your onboarding to submit for review. You&apos;re on step {step}/6.</p>
            )}
            {status === "pending" && step >= 6 && (
              <p className="mt-2 text-sm text-ink-700">Documents submitted. Our team is reviewing them; expect a response within 72 hours.</p>
            )}
            {isApproved && (
              <p className="mt-2 text-sm text-ink-700">You&apos;re approved. Open the Maxton Autoz mobile app to go online and receive job requests.</p>
            )}
            {status === "rejected" && (
              <p className="mt-2 text-sm text-red-700">Your application was rejected. Review the notes and resubmit.</p>
            )}
            {status === "suspended" && (
              <p className="mt-2 text-sm text-red-700">Your account is suspended. Contact support to reactivate.</p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              {step < 6 && <Link href="/become-a-pro/apply" className="btn-primary">Continue onboarding <ArrowRight size={14}/></Link>}
              {isApproved && <Link href="/#download" className="btn-primary"><Smartphone size={14}/> Open mobile app</Link>}
            </div>
          </div>
        </div>

        {/* KPIs (visible once approved) */}
        {isApproved && (
          <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-3">
            <Kpi label="Available" value={fmt(me?.wallet?.available_kobo)} />
            <Kpi label="Lifetime" value={fmt(me?.wallet?.lifetime_kobo)} />
            <Kpi label="Rating" value={`${(me?.stats?.avg_rating || 0).toFixed(1)}★`} />
            <Kpi label="Completed" value={String(me?.stats?.jobs_completed || 0)} />
          </div>
        )}
      </div>
    </section>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-4">
      <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-ink-500">{label}</div>
      <div className="mt-1 font-display text-xl font-black text-navy">{value}</div>
    </div>
  );
}

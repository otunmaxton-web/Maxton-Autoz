"use client";
import Link from "next/link";
import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { ClipboardList, Camera, AlertCircle, ChevronLeft } from "lucide-react";
import { useAuth, authErrorMessage } from "@/lib/authContext";

type Quote = {
  id: string;
  service: string;
  vehicle: string;
  description: string;
  photo_count: number;
  status: string;
  created_at: string;
  is_owned: boolean;
};

const STATUS_STYLE: Record<string, string> = {
  new: "bg-amber-100 text-amber-800",
  reviewing: "bg-sky-100 text-sky-800",
  sent: "bg-emerald-100 text-emerald-700",
  approved: "bg-emerald-100 text-emerald-700",
  declined: "bg-rose-100 text-rose-700",
};

export default function QuotesPage() {
  const router = useRouter();
  const { isLoading, isAuthenticated, fetchAuthed } = useAuth();
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  useEffect(() => { if (!isLoading && !isAuthenticated) router.replace("/login?redirect=/dashboard/quotes"); }, [isLoading, isAuthenticated, router]);

  const load = useCallback(async () => {
    setLoading(true); setErr("");
    try {
      const res = await fetchAuthed("/api/quotes/mine");
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) setErr(authErrorMessage(String(data.error || "")));
      else setQuotes(data.quotes || []);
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
        <Crumbs current="My quotes" />
        <div className="mt-6 flex items-end justify-between gap-4 flex-wrap">
          <div>
            <span className="eyebrow">• Dashboard</span>
            <h1 className="h2 mt-2 text-navy">My quotes.</h1>
            <p className="mt-2 text-sm text-ink-500">Track the status of every quote request you&rsquo;ve sent.</p>
          </div>
          <Link href="/quote" className="btn-primary"><ClipboardList size={14} /> New quote</Link>
        </div>

        {err && (
          <div className="mt-6 flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
            <AlertCircle size={16} className="shrink-0 mt-0.5" /><span>{err}</span>
          </div>
        )}

        <div className="mt-8 space-y-3">
          {loading ? (
            <p className="text-sm text-ink-500">Loading quotes…</p>
          ) : quotes.length === 0 ? (
            <div className="card p-8 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-navy/5 text-navy"><ClipboardList size={28} /></div>
              <h3 className="h3 mt-4 text-navy">No quotes yet.</h3>
              <p className="mt-2 text-sm text-ink-500">Request a quote with photos and we&rsquo;ll send you transparent pricing.</p>
              <Link href="/quote" className="btn-primary inline-flex mt-5">Get your first quote</Link>
            </div>
          ) : (
            quotes.map((q) => (
              <div key={q.id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-base font-extrabold text-navy capitalize">{q.service.replace(/-/g, " ")}</span>
                      <span className={`text-[10px] font-black uppercase tracking-[0.14em] px-2 py-0.5 rounded-full ${STATUS_STYLE[q.status] || "bg-ink-100 text-ink-700"}`}>{q.status}</span>
                      {q.photo_count > 0 && <span className="inline-flex items-center gap-1 text-[10px] font-bold text-ink-500"><Camera size={11} /> {q.photo_count}</span>}
                      {!q.is_owned && <span className="text-[10px] font-bold uppercase tracking-[0.14em] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">Guest — link to account</span>}
                    </div>
                    {q.vehicle && <div className="mt-1 text-xs text-ink-500">Vehicle: <span className="font-bold text-navy">{q.vehicle}</span></div>}
                    <p className="mt-2 text-sm text-ink-500 line-clamp-3">{q.description}</p>
                  </div>
                  <div className="text-[11px] font-bold text-ink-500">#{q.id}</div>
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

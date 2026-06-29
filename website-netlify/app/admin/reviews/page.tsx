"use client";

/**
 * /admin/reviews — Customer review moderation panel.
 *
 * Lists all PENDING (approved=false) customer reviews across all services so
 * an admin can approve them in bulk OR delete spam. Once approved the review
 * appears immediately on the public service detail page (after 5-min ISR).
 *
 * Calls /api/admin/service-reviews under the admin Bearer.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type Review = {
  id: number;
  service_slug: string;
  customer_name: string;
  rating: number;
  comment: string;
  photo_url: string | null;
  approved: boolean;
  created_at: string;
};

function authHeaders(): Record<string, string> {
  const tok = typeof window !== "undefined"
    ? sessionStorage.getItem("admin_token") || localStorage.getItem("access_token")
    : null;
  return tok ? { Authorization: `Bearer ${tok}` } : {};
}

function StarRow({ value }: { value: number }) {
  return (
    <div className="flex gap-0.5 text-sm" aria-label={`${value} of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={n <= value ? "text-amber-500" : "text-slate-300"}>★</span>
      ))}
    </div>
  );
}

export default function AdminReviews() {
  const [items, setItems] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const res = await fetch("/api/admin/service-reviews", { headers: authHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "load_failed");
      setItems(Array.isArray(data.reviews) ? data.reviews : []);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not load reviews");
    }
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const approve = async (id: number) => {
    setBusyId(id);
    try {
      const res = await fetch("/api/admin/service-reviews", {
        method: "PATCH", headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ id, approved: true }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({})))?.error || "approve_failed");
      load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not approve");
    }
    setBusyId(null);
  };
  const remove = async (id: number) => {
    if (!confirm("Delete this review permanently?")) return;
    setBusyId(id);
    try {
      const res = await fetch("/api/admin/service-reviews", {
        method: "DELETE", headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({})))?.error || "delete_failed");
      load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not delete");
    }
    setBusyId(null);
  };

  return (
    <div className="max-w-5xl mx-auto p-6 md:p-10">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Review moderation</h1>
          <p className="mt-1 text-sm text-slate-500">
            Approve customer reviews before they appear on the public service pages, or delete spam.
          </p>
        </div>
        <Link href="/admin/services" className="text-sm font-bold text-slate-700 hover:text-slate-900 underline">
          ← Back to services
        </Link>
      </div>

      {err ? (
        <div role="alert" className="mt-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-100">
          {err}
        </div>
      ) : null}

      {loading ? (
        <p className="mt-10 text-sm text-slate-500 italic">Loading…</p>
      ) : items.length === 0 ? (
        <div className="mt-10 rounded-2xl bg-slate-50 ring-1 ring-slate-200 p-10 text-center">
          <h2 className="text-base font-extrabold text-slate-900">All caught up</h2>
          <p className="mt-2 text-sm text-slate-500">No pending reviews waiting on moderation.</p>
        </div>
      ) : (
        <div className="mt-8 space-y-4">
          {items.map((r) => (
            <article key={r.id} className="rounded-xl bg-white ring-1 ring-slate-200 p-5 shadow-sm">
              <header className="flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    {r.customer_name || "Anonymous customer"}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    on <Link href={`/services/${r.service_slug}`} className="font-bold text-slate-700 underline">{r.service_slug}</Link>
                    {" · "}
                    {new Date(r.created_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}
                  </p>
                </div>
                <StarRow value={r.rating} />
              </header>
              <p className="mt-3 text-sm text-slate-700 leading-6 whitespace-pre-wrap">{r.comment}</p>
              <div className="mt-4 flex gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => approve(r.id)}
                  disabled={busyId === r.id}
                  className="px-4 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-bold disabled:opacity-50"
                >
                  {busyId === r.id ? "Working…" : "Approve & publish"}
                </button>
                <button
                  type="button"
                  onClick={() => remove(r.id)}
                  disabled={busyId === r.id}
                  className="px-4 py-1.5 rounded-full border border-slate-300 text-xs font-bold text-slate-700 hover:border-red-500 hover:text-red-600 disabled:opacity-50"
                >
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

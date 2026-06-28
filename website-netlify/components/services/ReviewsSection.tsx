"use client";

import { useState } from "react";
import { Star, MessageSquarePlus, Loader2, Check } from "lucide-react";

type Review = {
  id: number;
  name: string;
  rating: number;
  comment: string;
  photo_url: string | null;
  created_at: Date | string;
};

function StarRow({ value, onChange, size = 16 }: { value: number; onChange?: (n: number) => void; size?: number }) {
  return (
    <div className="flex items-center gap-1" aria-label={`Rating ${value} of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange?.(n)}
          disabled={!onChange}
          className={onChange ? "cursor-pointer" : "cursor-default"}
          aria-label={`${n} star${n === 1 ? "" : "s"}`}
        >
          <Star
            size={size}
            className={n <= value ? "fill-gold stroke-gold" : "stroke-ink-300"}
          />
        </button>
      ))}
    </div>
  );
}

/**
 * Reviews block — lists approved reviews + lets customers submit a new one.
 *
 * Submission lands in service_reviews with approved=false; an admin must
 * publish it via the CMS before it appears on the public page. We show a
 * friendly "thanks, queued for moderation" confirmation on success.
 */
export default function ReviewsSection({
  slug,
  serviceName,
  reviews,
  avgRating,
  reviewCount,
}: {
  slug: string;
  serviceName: string;
  reviews: Review[];
  avgRating: number;
  reviewCount: number;
}) {
  const [name, setName] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "ok" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!comment.trim()) {
      setStatus("error");
      setErrorMessage("Please share what worked or didn't work for you.");
      return;
    }
    setStatus("submitting");
    setErrorMessage("");
    try {
      const res = await fetch(`/api/service/${encodeURIComponent(slug)}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() || "Anonymous", rating, comment: comment.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus("error");
        setErrorMessage(data?.error || "Could not submit your review. Please try again.");
        return;
      }
      setStatus("ok");
      setName("");
      setComment("");
      setRating(5);
    } catch (err) {
      setStatus("error");
      setErrorMessage(err instanceof Error ? err.message : "Network error");
    }
  };

  return (
    <section data-testid="reviews-section">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <span className="eyebrow">• Customer reviews</span>
          <h2 className="h2 mt-3 text-navy">What our customers say.</h2>
          {reviewCount > 0 ? (
            <p className="mt-2 flex items-center gap-2 text-sm text-ink-600">
              <StarRow value={Math.round(avgRating)} size={14} />
              <span className="font-bold text-navy">{avgRating.toFixed(1)}</span>
              <span>• {reviewCount} verified review{reviewCount === 1 ? "" : "s"}</span>
            </p>
          ) : (
            <p className="mt-2 text-sm text-ink-500">Be the first to leave a review for this service.</p>
          )}
        </div>
      </div>

      {reviews.length > 0 ? (
        <div className="mt-7 grid gap-5 md:grid-cols-2">
          {reviews.map((r) => (
            <article key={r.id} className="card p-5">
              <header className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-navy">{r.name || "Verified customer"}</h3>
                <StarRow value={r.rating} size={13} />
              </header>
              <p className="mt-3 text-[14px] leading-6 text-ink-600">{r.comment}</p>
            </article>
          ))}
        </div>
      ) : null}

      {/* Submission form */}
      <div className="mt-10 card p-6">
        <div className="flex items-center gap-2 text-navy">
          <MessageSquarePlus size={18} className="text-gold" />
          <h3 className="text-base font-extrabold">Share your experience</h3>
        </div>
        <p className="mt-1.5 text-sm text-ink-500">
          Help other customers choose with confidence. Reviews are published after a quick moderation check.
        </p>

        {status === "ok" ? (
          <div role="status" className="mt-6 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-emerald-700 ring-1 ring-emerald-100">
            <Check size={16} />
            <span className="text-sm font-semibold">Thanks! Your review will appear after our team approves it.</span>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-5 grid gap-4">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block">
                <span className="block text-[11px] font-bold uppercase tracking-[0.12em] text-ink-500">Your name (optional)</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={80}
                  placeholder="e.g. Tope A."
                  className="mt-1.5 w-full rounded-lg border border-ink-200 bg-white px-3 py-2.5 text-sm focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/20"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-bold uppercase tracking-[0.12em] text-ink-500">Rating</span>
                <div className="mt-2.5">
                  <StarRow value={rating} onChange={setRating} size={22} />
                </div>
              </label>
            </div>
            <label className="block">
              <span className="block text-[11px] font-bold uppercase tracking-[0.12em] text-ink-500">Your review *</span>
              <textarea
                required
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                maxLength={1000}
                placeholder={`How was your ${serviceName} experience?`}
                className="mt-1.5 w-full min-h-[100px] rounded-lg border border-ink-200 bg-white px-3 py-2.5 text-sm focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/20"
              />
              <span className="mt-1 block text-xs text-ink-400">{comment.length}/1000</span>
            </label>

            {status === "error" && errorMessage ? (
              <div role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-100">
                {errorMessage}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={status === "submitting"}
              className="btn-dark self-start disabled:opacity-60"
            >
              {status === "submitting" ? (
                <>
                  <Loader2 size={16} className="animate-spin" /> Submitting…
                </>
              ) : (
                "Submit review"
              )}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}

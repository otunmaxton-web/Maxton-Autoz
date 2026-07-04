"use client";
/**
 * Public "Delete your account" landing page.
 *
 * Required by Apple App Store review — the app listing must include a public
 * URL that explains account deletion so reviewers (and users) can find it
 * without logging in. Path: /delete-account
 *
 * If the visitor is signed in we ALSO expose the self-service delete button,
 * hitting the same DELETE /api/users/me endpoint the mobile app uses.
 */
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Trash2,
  Mail,
  Phone,
  Smartphone,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  Loader2,
} from "lucide-react";
import { useAuth } from "@/lib/authContext";

const SUPPORT_EMAIL = "hello@maxtonautoz.com";
const SUPPORT_PHONE = "+2348109964986";

export default function DeleteAccountPage() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading, logout, fetchAuthed } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function onDelete() {
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetchAuthed("/api/users/me", { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        throw new Error(data?.error || `Delete failed (${res.status})`);
      }
      setDone(true);
      // Sign the user out locally so the UI doesn't try to hit endpoints with a
      // now-invalid token.
      logout();
    } catch (e: any) {
      setError(e?.message || "Something went wrong. Please try again or email us.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      {/* ── Hero ────────────────────────────────────────── */}
      <section className="bg-navy text-white">
        <div className="container-page py-16 md:py-24">
          <span className="eyebrow-light">• Account</span>
          <h1 className="h1 mt-3 text-white max-w-2xl">Delete your Maxton account.</h1>
          <p className="mt-5 text-white/75 max-w-2xl text-base md:text-lg">
            We&apos;re sorry to see you go. This page explains exactly what happens when you
            delete your Maxton Autoz account, how to do it from the app or the web, and how
            to reach us if you&apos;d rather email support.
          </p>
        </div>
      </section>

      {/* ── Body ────────────────────────────────────────── */}
      <section className="section bg-ink-50">
        <div className="container-page grid gap-8 lg:grid-cols-3">
          {/* Left column — explainer */}
          <div className="lg:col-span-2 space-y-6">
            {/* What gets deleted */}
            <div className="card p-6 md:p-8">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy text-white">
                  <ShieldCheck size={18} />
                </div>
                <h2 className="font-display text-xl md:text-2xl font-black text-navy">
                  What we delete
                </h2>
              </div>
              <ul className="mt-5 space-y-3 text-sm md:text-base text-ink-700">
                <li className="flex gap-3">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-navy" />
                  <span>Your name, email address, phone number and profile.</span>
                </li>
                <li className="flex gap-3">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-navy" />
                  <span>Every vehicle you saved (make, model, plate, VIN, photos).</span>
                </li>
                <li className="flex gap-3">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-navy" />
                  <span>Your mechanic profile and verification documents, if applicable.</span>
                </li>
                <li className="flex gap-3">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-navy" />
                  <span>All authentication tokens, so you&apos;ll be signed out everywhere.</span>
                </li>
              </ul>
            </div>

            {/* What we keep */}
            <div className="card p-6 md:p-8">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold text-navy">
                  <AlertTriangle size={18} />
                </div>
                <h2 className="font-display text-xl md:text-2xl font-black text-navy">
                  What we anonymise (and keep)
                </h2>
              </div>
              <p className="mt-4 text-sm md:text-base text-ink-700">
                To meet Nigerian tax, warranty and dispute-resolution rules, records of
                completed bookings and paid quotes are kept — but your name, email and
                phone number are stripped from them and replaced with
                <code className="mx-1 rounded bg-ink-100 px-1.5 py-0.5 text-[13px]">
                  deleted+&lt;id&gt;@maxton.local
                </code>
                . After deletion nobody at Maxton can tie those historical rows back to you.
              </p>
            </div>

            {/* How to delete — mobile app */}
            <div className="card p-6 md:p-8">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy text-white">
                  <Smartphone size={18} />
                </div>
                <h2 className="font-display text-xl md:text-2xl font-black text-navy">
                  Delete from the Maxton app
                </h2>
              </div>
              <ol className="mt-5 space-y-3 text-sm md:text-base text-ink-700 list-decimal pl-5">
                <li>Open the Maxton Autoz app on your phone.</li>
                <li>Tap <strong>Account</strong> in the bottom navigation.</li>
                <li>Scroll down and tap <strong>Delete my account</strong>.</li>
                <li>Confirm on the pop-up. Your account is removed immediately.</li>
              </ol>
            </div>

            {/* How to delete — web */}
            <div className="card p-6 md:p-8">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy text-white">
                  <Trash2 size={18} />
                </div>
                <h2 className="font-display text-xl md:text-2xl font-black text-navy">
                  Delete from the web
                </h2>
              </div>
              <p className="mt-4 text-sm md:text-base text-ink-700">
                Sign in on this website and use the button in the right-hand card. If
                you&apos;ve lost access to your account, email us at{" "}
                <a href={`mailto:${SUPPORT_EMAIL}?subject=Delete%20my%20account`} className="underline underline-offset-2 font-semibold text-navy">
                  {SUPPORT_EMAIL}
                </a>{" "}
                from the address on file and we&apos;ll process it within 72 hours.
              </p>
            </div>

            {/* Contact fallback */}
            <div className="rounded-3xl bg-navy text-white p-6 md:p-8 flex flex-wrap items-center gap-6 justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/70">
                  Prefer to talk to a human?
                </div>
                <div className="mt-1 font-display text-2xl font-extrabold">
                  Our team is on Nigerian business hours.
                </div>
                <div className="mt-2 flex flex-wrap gap-4 text-sm text-white/80">
                  <a href={`mailto:${SUPPORT_EMAIL}`} className="inline-flex items-center gap-1.5 hover:text-white">
                    <Mail size={14} /> {SUPPORT_EMAIL}
                  </a>
                  <a href={`tel:${SUPPORT_PHONE}`} className="inline-flex items-center gap-1.5 hover:text-white">
                    <Phone size={14} /> +234 810 996 4986
                  </a>
                </div>
              </div>
              <Link href="/contact" className="inline-flex items-center gap-2 rounded-full bg-gold px-5 py-3 text-sm font-bold text-navy">
                Contact us <ArrowRight size={14} />
              </Link>
            </div>
          </div>

          {/* Right column — action card */}
          <aside className="lg:col-span-1">
            <div className="card p-6 md:p-7 sticky top-24">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-100 text-red-700">
                  <Trash2 size={18} />
                </div>
                <h3 className="font-display text-lg font-black text-navy">
                  Delete now
                </h3>
              </div>

              {done ? (
                <div className="mt-5 rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800">
                  <div className="font-bold">Account deleted.</div>
                  <p className="mt-1">
                    Your Maxton Autoz account has been permanently removed. Thank you for
                    riding with us.
                  </p>
                  <button
                    onClick={() => router.replace("/")}
                    className="mt-4 inline-flex items-center gap-2 text-navy font-bold underline underline-offset-2"
                  >
                    Back to homepage <ArrowRight size={14} />
                  </button>
                </div>
              ) : isLoading ? (
                <p className="mt-5 text-sm text-ink-500">Checking sign-in status…</p>
              ) : !isAuthenticated ? (
                <>
                  <p className="mt-4 text-sm text-ink-700">
                    Sign in first so we can verify the account before deleting it.
                  </p>
                  <Link
                    href="/login?redirect=/delete-account"
                    className="mt-5 btn-primary w-full justify-center"
                  >
                    Sign in to delete <ArrowRight size={14} />
                  </Link>
                  <p className="mt-4 text-xs text-ink-500">
                    No access to your account? Email us at{" "}
                    <a
                      href={`mailto:${SUPPORT_EMAIL}?subject=Delete%20my%20account`}
                      className="underline text-navy"
                    >
                      {SUPPORT_EMAIL}
                    </a>{" "}
                    from your registered email address.
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-4 text-sm text-ink-700">
                    You&apos;re signed in as <strong>{user?.email}</strong>. Deleting is
                    immediate and can&apos;t be undone.
                  </p>

                  {!confirming ? (
                    <button
                      onClick={() => setConfirming(true)}
                      className="mt-5 w-full inline-flex items-center justify-center gap-2 rounded-full bg-red-600 hover:bg-red-700 text-white font-bold px-5 py-3 text-sm transition"
                    >
                      <Trash2 size={14} /> Delete my account
                    </button>
                  ) : (
                    <div className="mt-5 space-y-3">
                      <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-800">
                        <strong className="block mb-1">Are you sure?</strong>
                        This permanently removes your profile, vehicles and mechanic data.
                        Past bookings will be anonymised. This cannot be undone.
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setConfirming(false)}
                          disabled={submitting}
                          className="flex-1 rounded-full border border-ink-200 bg-white text-navy font-bold px-4 py-2.5 text-sm hover:bg-ink-50 disabled:opacity-60"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={onDelete}
                          disabled={submitting}
                          className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-red-600 hover:bg-red-700 text-white font-bold px-4 py-2.5 text-sm disabled:opacity-60"
                        >
                          {submitting ? (
                            <>
                              <Loader2 size={14} className="animate-spin" /> Deleting…
                            </>
                          ) : (
                            <>Yes, delete</>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {error && (
                    <div className="mt-3 rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-800">
                      {error}
                    </div>
                  )}
                </>
              )}

              <p className="mt-6 text-[11px] text-ink-500 leading-relaxed">
                Endpoint: <code className="bg-ink-100 px-1 rounded">DELETE /api/users/me</code> ·
                Anonymised bookings retained for regulatory compliance ·
                See our{" "}
                <a href={`mailto:${SUPPORT_EMAIL}`} className="underline">
                  Privacy contact
                </a>
                .
              </p>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}

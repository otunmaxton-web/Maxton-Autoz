"use client";
/**
 * Public "Delete your account" landing page.
 *
 * Required by Apple App Store review AND Google Play. This page MUST return
 * HTTP 200 without login. Contains three routes to deletion:
 *
 *   1. Signed-in user  → password-gated in-place delete (calls DELETE /api/users/me)
 *   2. Anonymous user  → filed request form (POST /api/account/deletion-request)
 *   3. Fallback        → email support@maxtonautoz.com from the address on file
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
  Lock,
} from "lucide-react";
import { useAuth } from "@/lib/authContext";

const SUPPORT_EMAIL = "hello@maxtonautoz.com";
const SUPPORT_PHONE = "+2348109964986";

export default function DeleteAccountPage() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading, logout, fetchAuthed } = useAuth();

  // Signed-in delete flow -------------------------------------------------
  const [password, setPassword] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  // Anonymous request-form state -----------------------------------------
  const [reqName, setReqName] = useState("");
  const [reqEmail, setReqEmail] = useState("");
  const [reqPhone, setReqPhone] = useState("");
  const [reqReason, setReqReason] = useState("");
  const [reqCompany, setReqCompany] = useState(""); // honeypot
  const [reqSubmitting, setReqSubmitting] = useState(false);
  const [reqError, setReqError] = useState<string | null>(null);
  const [reqRefId, setReqRefId] = useState<number | null>(null);

  async function onDelete() {
    setError(null);
    if (!password) {
      setError("Please enter your current password to confirm deletion.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetchAuthed("/api/users/me", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        throw new Error(
          data?.error === "invalid_password"
            ? "That password doesn't match our records. Please try again."
            : data?.error === "rate_limited"
              ? "Too many attempts. Please wait a few minutes and try again."
              : data?.error || `Delete failed (${res.status})`,
        );
      }
      setDone(true);
      logout();
    } catch (e: any) {
      setError(e?.message || "Something went wrong. Please try again or email us.");
    } finally {
      setSubmitting(false);
    }
  }

  async function onSubmitRequest(e: React.FormEvent) {
    e.preventDefault();
    setReqError(null);
    if (!reqName.trim() || !reqEmail.trim()) {
      setReqError("Name and email are required.");
      return;
    }
    setReqSubmitting(true);
    try {
      const res = await fetch("/api/account/deletion-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: reqName,
          email: reqEmail,
          phone: reqPhone,
          reason: reqReason,
          company: reqCompany,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        throw new Error(
          data?.error === "rate_limited"
            ? "You've already filed several requests recently. Try again in an hour."
            : data?.error || `Submission failed (${res.status})`,
        );
      }
      setReqRefId(data.request_id ?? 0);
    } catch (e: any) {
      setReqError(e?.message || "Could not submit request. Please try again.");
    } finally {
      setReqSubmitting(false);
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
            to file a request if you no longer have access to your account.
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
                {[
                  "Your name, email address, phone number and profile.",
                  "Every vehicle you saved (make, model, plate, VIN, photos).",
                  "Your mechanic profile and verification documents (if applicable).",
                  "All authentication credentials and refresh tokens — signed out everywhere.",
                  "Saved preferences and account settings.",
                ].map((line) => (
                  <li key={line} className="flex gap-3">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-navy" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* What we anonymise */}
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
              <p className="mt-3 text-sm md:text-base text-ink-700">
                Expected timeframe: <strong>immediate</strong> for self-service (app or web),
                and <strong>within 72 hours</strong> for filed requests reviewed by our team.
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
                <li>Enter your password and confirm on the pop-up. Your account is removed immediately.</li>
              </ol>
            </div>

            {/* Anonymous request form */}
            <div id="request" className="card p-6 md:p-8">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-100 text-red-700">
                  <Mail size={18} />
                </div>
                <h2 className="font-display text-xl md:text-2xl font-black text-navy">
                  File a deletion request
                </h2>
              </div>
              <p className="mt-3 text-sm text-ink-700">
                Use this form if you can&apos;t log in anymore. We&apos;ll verify the request from
                the email on file and complete deletion within 72 hours.
              </p>

              {reqRefId != null ? (
                <div className="mt-5 rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800">
                  <div className="font-bold">Request received.</div>
                  <p className="mt-1">
                    Your reference is <strong>DEL-{reqRefId}</strong>. We&apos;ve sent a
                    confirmation email to <strong>{reqEmail}</strong>. Our team will review
                    it within 72 hours.
                  </p>
                </div>
              ) : (
                <form onSubmit={onSubmitRequest} className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-1">
                    <label className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-500">Full name *</label>
                    <input
                      value={reqName}
                      onChange={(e) => setReqName(e.target.value)}
                      className="mt-2 w-full rounded-xl border border-ink-200 bg-white px-4 py-2.5 text-sm text-navy focus:outline-none focus:ring-2 focus:ring-navy/20"
                      required
                      maxLength={120}
                      autoComplete="name"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-500">Email on file *</label>
                    <input
                      type="email"
                      value={reqEmail}
                      onChange={(e) => setReqEmail(e.target.value)}
                      className="mt-2 w-full rounded-xl border border-ink-200 bg-white px-4 py-2.5 text-sm text-navy focus:outline-none focus:ring-2 focus:ring-navy/20"
                      required
                      maxLength={200}
                      autoComplete="email"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-500">Phone (optional)</label>
                    <input
                      type="tel"
                      value={reqPhone}
                      onChange={(e) => setReqPhone(e.target.value)}
                      className="mt-2 w-full rounded-xl border border-ink-200 bg-white px-4 py-2.5 text-sm text-navy focus:outline-none focus:ring-2 focus:ring-navy/20"
                      maxLength={40}
                      autoComplete="tel"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-500">Reason (optional)</label>
                    <textarea
                      value={reqReason}
                      onChange={(e) => setReqReason(e.target.value)}
                      rows={3}
                      className="mt-2 w-full rounded-xl border border-ink-200 bg-white px-4 py-2.5 text-sm text-navy focus:outline-none focus:ring-2 focus:ring-navy/20 resize-none"
                      maxLength={1000}
                      placeholder="Tell us anything you'd like us to know…"
                    />
                  </div>

                  {/* Honeypot — hidden from real users, catches bots. */}
                  <input
                    tabIndex={-1}
                    aria-hidden="true"
                    autoComplete="off"
                    value={reqCompany}
                    onChange={(e) => setReqCompany(e.target.value)}
                    style={{ position: "absolute", left: "-10000px", width: "1px", height: "1px" }}
                    name="company"
                  />

                  {reqError && (
                    <div className="sm:col-span-2 rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-800">
                      {reqError}
                    </div>
                  )}

                  <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={reqSubmitting}
                      className="inline-flex items-center gap-2 rounded-full bg-navy hover:bg-navy/90 text-white font-bold px-5 py-3 text-sm transition disabled:opacity-60"
                    >
                      {reqSubmitting ? (
                        <>
                          <Loader2 size={14} className="animate-spin" /> Submitting…
                        </>
                      ) : (
                        <>Submit request <ArrowRight size={14} /></>
                      )}
                    </button>
                    <span className="text-xs text-ink-500">
                      We&apos;ll email you a confirmation with a reference number.
                    </span>
                  </div>
                </form>
              )}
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
                    Lost access? Use the{" "}
                    <a href="#request" className="underline text-navy">deletion request form</a>{" "}
                    below or email{" "}
                    <a
                      href={`mailto:${SUPPORT_EMAIL}?subject=Delete%20my%20account`}
                      className="underline text-navy"
                    >
                      {SUPPORT_EMAIL}
                    </a>{" "}
                    from your registered address.
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-4 text-sm text-ink-700">
                    You&apos;re signed in as <strong>{user?.email}</strong>. Deleting is
                    immediate and cannot be undone.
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
                      <label className="block">
                        <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-500">
                          Confirm your password
                        </span>
                        <div className="mt-2 relative">
                          <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
                          <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full rounded-xl border border-ink-200 bg-white pl-9 pr-3 py-2.5 text-sm text-navy focus:outline-none focus:ring-2 focus:ring-red-300"
                            placeholder="Current password"
                            autoComplete="current-password"
                          />
                        </div>
                      </label>
                      <div className="flex gap-2">
                        <button
                          onClick={() => { setConfirming(false); setPassword(""); setError(null); }}
                          disabled={submitting}
                          className="flex-1 rounded-full border border-ink-200 bg-white text-navy font-bold px-4 py-2.5 text-sm hover:bg-ink-50 disabled:opacity-60"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={onDelete}
                          disabled={submitting || !password}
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
                Read our{" "}
                <Link href="/privacy-policy#account-deletion" className="underline text-navy">
                  Privacy Policy
                </Link>{" "}
                for the full data-retention breakdown.
              </p>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}

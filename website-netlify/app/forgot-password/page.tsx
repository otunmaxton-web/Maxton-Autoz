"use client";
import Link from "next/link";
import { useState } from "react";
import { CheckCircle2, AlertCircle, Mail } from "lucide-react";
import { authErrorMessage } from "@/lib/authContext";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({} as Record<string, unknown>));
      if (!res.ok) { setErr(authErrorMessage(String(data.error || ""))); setBusy(false); return; }
      setSent(true); setBusy(false);
    } catch {
      setErr("Network error. Please try again.");
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <section className="section bg-ink-50 min-h-[80vh]">
        <div className="container-page max-w-md">
          <div className="card p-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 size={28} />
            </div>
            <h1 className="h3 mt-5 text-navy">Check your email.</h1>
            <p className="mt-3 text-sm text-ink-500">
              If an account exists for <span className="font-bold text-navy">{email}</span>, we’ve sent a password reset link.
              The link expires in 15 minutes.
            </p>
            <Link href="/login" className="mt-7 btn-primary inline-flex">Back to sign in</Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="section bg-ink-50 min-h-[80vh]">
      <div className="container-page max-w-md">
        <div className="card p-7 md:p-8">
          <span className="eyebrow">• Forgot password</span>
          <h1 className="h2 mt-2 text-navy">Reset link.</h1>
          <p className="mt-2 text-sm text-ink-500">Enter the email you registered with. We’ll email you a secure reset link.</p>
          <form onSubmit={onSubmit} className="mt-7 space-y-4">
            <label className="block">
              <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-navy/70 mb-1.5">Email <span className="text-ember">*</span></span>
              <input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="w-full rounded-xl bg-ink-50 border border-ink-200 px-4 py-3 text-[15px] font-medium text-navy outline-none focus:border-navy transition placeholder:text-ink-400" />
            </label>
            {err && (
              <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
                <AlertCircle size={16} className="shrink-0 mt-0.5" /><span>{err}</span>
              </div>
            )}
            <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-60">
              <Mail size={14} /> {busy ? "Sending…" : "Send reset link"}
            </button>
            <p className="text-center text-sm text-ink-500">
              Remembered it? <Link href="/login" className="font-bold text-navy underline underline-offset-2">Sign in</Link>
            </p>
          </form>
        </div>
      </div>
    </section>
  );
}

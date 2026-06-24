"use client";
import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, AlertCircle, KeyRound, Eye, EyeOff } from "lucide-react";
import { authErrorMessage } from "@/lib/authContext";

function ResetForm() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token") || "";
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");

  if (!token) {
    return (
      <div className="card p-7 md:p-8">
        <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
          <AlertCircle size={16} className="shrink-0 mt-0.5" />
          <span>Reset link is missing or invalid. Please request a new one.</span>
        </div>
        <Link href="/forgot-password" className="mt-5 btn-primary inline-flex">Request new link</Link>
      </div>
    );
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 8) { setErr(authErrorMessage("password_too_weak")); return; }
    setBusy(true); setErr("");
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reset_token: token, new_password: pw }),
      });
      const data = await res.json().catch(() => ({} as Record<string, unknown>));
      setBusy(false);
      if (!res.ok || !data.ok) { setErr(authErrorMessage(String(data.error || ""))); return; }
      setDone(true);
      setTimeout(() => router.replace("/login"), 2500);
    } catch {
      setBusy(false);
      setErr("Network error. Please try again.");
    }
  }

  if (done) {
    return (
      <div className="card p-8 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
          <CheckCircle2 size={28} />
        </div>
        <h1 className="h3 mt-5 text-navy">Password updated.</h1>
        <p className="mt-3 text-sm text-ink-500">Redirecting to sign in…</p>
      </div>
    );
  }

  return (
    <div className="card p-7 md:p-8">
      <span className="eyebrow">• Reset password</span>
      <h1 className="h2 mt-2 text-navy">New password.</h1>
      <p className="mt-2 text-sm text-ink-500">Choose a strong password — at least 8 characters.</p>
      <form onSubmit={onSubmit} className="mt-7 space-y-4">
        <label className="block">
          <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-navy/70 mb-1.5">New password <span className="text-ember">*</span></span>
          <div className="relative">
            <input required minLength={8} type={show ? "text" : "password"} autoComplete="new-password" value={pw}
              onChange={(e) => setPw(e.target.value)} placeholder="••••••••"
              className="w-full rounded-xl bg-ink-50 border border-ink-200 px-4 py-3 pr-12 text-[15px] font-medium text-navy outline-none focus:border-navy transition placeholder:text-ink-400" />
            <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-500 hover:text-navy">
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </label>
        {err && (
          <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
            <AlertCircle size={16} className="shrink-0 mt-0.5" /><span>{err}</span>
          </div>
        )}
        <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-60">
          <KeyRound size={14} /> {busy ? "Updating…" : "Update password"}
        </button>
      </form>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <section className="section bg-ink-50 min-h-[80vh]">
      <div className="container-page max-w-md">
        <Suspense fallback={<div className="text-sm text-ink-500">Loading…</div>}>
          <ResetForm />
        </Suspense>
      </div>
    </section>
  );
}

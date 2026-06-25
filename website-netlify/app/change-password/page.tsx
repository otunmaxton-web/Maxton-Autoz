"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, AlertCircle, CheckCircle2, KeyRound, ShieldAlert } from "lucide-react";
import { useAuth, authErrorMessage } from "@/lib/authContext";

function ChangePasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const forced = params.get("forced") === "1";
  const { user, isLoading, isAuthenticated, changePassword } = useAuth();

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);

  // Must be signed in to change a password.
  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace("/login?redirect=/change-password");
  }, [isLoading, isAuthenticated, router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (next.length < 8) { setErr(authErrorMessage("password_too_weak")); return; }
    if (next !== confirm) { setErr(authErrorMessage("password_mismatch")); return; }
    setBusy(true); setErr("");
    const r = await changePassword(current, next);
    setBusy(false);
    if (!r.ok) { setErr(authErrorMessage(r.error || "")); return; }
    setDone(true);
    const dest = user?.role === "admin" ? "/admin" : "/dashboard";
    setTimeout(() => router.replace(dest), 1400);
  }

  if (done) {
    return (
      <div className="card p-8 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
          <CheckCircle2 size={28} />
        </div>
        <h1 className="h3 mt-5 text-navy">Password updated.</h1>
        <p className="mt-3 text-sm text-ink-500">Redirecting you to your dashboard…</p>
      </div>
    );
  }

  return (
    <div className="card p-7 md:p-8">
      <span className="eyebrow">• Account security</span>
      <h1 className="h2 mt-2 text-navy">Change password.</h1>
      {forced ? (
        <div className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800">
          <ShieldAlert size={16} className="shrink-0 mt-0.5" />
          <span>For your security, please set a new password before continuing. This is required on your first sign-in.</span>
        </div>
      ) : (
        <p className="mt-2 text-sm text-ink-500">Choose a strong password you don’t use anywhere else.</p>
      )}

      <form onSubmit={onSubmit} className="mt-7 space-y-4">
        <Field label="Current password" required>
          <input required type={show ? "text" : "password"} autoComplete="current-password"
            value={current} onChange={(e) => setCurrent(e.target.value)} placeholder="••••••••" className={inputCls} />
        </Field>
        <Field label="New password" required hint="min 8 chars">
          <div className="relative">
            <input required minLength={8} type={show ? "text" : "password"} autoComplete="new-password"
              value={next} onChange={(e) => setNext(e.target.value)} placeholder="••••••••" className={inputCls + " pr-12"} />
            <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-500 hover:text-navy">
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </Field>
        <Field label="Confirm new password" required>
          <input required minLength={8} type={show ? "text" : "password"} autoComplete="new-password"
            value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="••••••••" className={inputCls} />
        </Field>
        {err && (
          <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
            <AlertCircle size={16} className="shrink-0 mt-0.5" /><span>{err}</span>
          </div>
        )}
        <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-60">
          <KeyRound size={14} /> {busy ? "Updating…" : "Update password"}
        </button>
        {!forced && (
          <p className="text-center text-sm text-ink-500">
            <Link href="/dashboard" className="font-bold text-navy underline underline-offset-2">Back to dashboard</Link>
          </p>
        )}
      </form>
    </div>
  );
}

export default function ChangePasswordPage() {
  return (
    <section className="section bg-ink-50 min-h-[80vh]">
      <div className="container-page max-w-md">
        <Suspense fallback={<div className="text-sm text-ink-500">Loading…</div>}>
          <ChangePasswordForm />
        </Suspense>
      </div>
    </section>
  );
}

const inputCls = "w-full rounded-xl bg-ink-50 border border-ink-200 px-4 py-3 text-[15px] font-medium text-navy outline-none focus:border-navy transition placeholder:text-ink-400";
function Field({ label, required, hint, children }: { label: string; required?: boolean; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-navy/70">{label} {required && <span className="text-ember">*</span>}</span>
        {hint && <span className="text-[11px] text-ink-500">{hint}</span>}
      </div>
      {children}
    </label>
  );
}

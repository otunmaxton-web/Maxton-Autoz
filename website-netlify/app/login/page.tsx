"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Eye, EyeOff, AlertCircle, LogIn } from "lucide-react";
import { useAuth, authErrorMessage } from "@/lib/authContext";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  // Explicit ?redirect=… wins. Otherwise we route based on role AFTER the
  // login response arrives (Pros land on /pro/dashboard, everyone else on
  // /dashboard). Keeps parity with the mobile app's role-based routing.
  const explicitRedirect = params.get("redirect");
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    const r = await login(email, password, remember);
    setBusy(false);
    if (!r.ok) { setErr(authErrorMessage(r.error || "")); return; }
    // Force the password change on first sign-in (e.g. the seeded admin).
    if (r.user?.must_change_password) { router.replace("/change-password?forced=1"); return; }
    // Role-based routing: mechanics/pros go straight to the Pro dashboard.
    // If the URL specified an explicit ?redirect= we honour it (link-in flows).
    const isPro = r.user?.role === "mechanic";
    const dest = explicitRedirect || (isPro ? "/pro/dashboard" : "/dashboard");
    router.replace(dest);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field label="Email" required>
        <input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com" className={inputCls} />
      </Field>
      <Field label="Password" required hint={<Link href="/forgot-password" className="text-[11px] font-bold text-navy underline underline-offset-2">Forgot?</Link>}>
        <div className="relative">
          <input required type={show ? "text" : "password"} autoComplete="current-password" value={password}
            onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className={inputCls + " pr-12"} />
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-500 hover:text-navy">
            {show ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>
      </Field>
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-2 cursor-pointer select-none">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)}
            className="h-4 w-4 rounded border-ink-300 text-navy focus:ring-navy" />
          <span className="text-[13px] font-semibold text-ink-600">Remember me</span>
        </label>
        <Link href="/forgot-password" className="text-[13px] font-bold text-navy underline underline-offset-2">Forgot password?</Link>
      </div>
      {err && (
        <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
          <AlertCircle size={16} className="shrink-0 mt-0.5" /><span>{err}</span>
        </div>
      )}
      <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-60">
        <LogIn size={14} /> {busy ? "Signing in…" : "Sign in"}
      </button>
      <p className="text-center text-sm text-ink-500">
        New to Maxton? <Link href="/register" className="font-bold text-navy underline underline-offset-2">Create account</Link>
      </p>
    </form>
  );
}

export default function LoginPage() {
  return (
    <section className="section bg-ink-50 min-h-[80vh]">
      <div className="container-page max-w-md">
        <div className="card p-7 md:p-8">
          <span className="eyebrow">• Sign in</span>
          <h1 className="h2 mt-2 text-navy">Welcome back.</h1>
          <p className="mt-2 text-sm text-ink-500">Access your bookings, quotes, and saved vehicles.</p>
          <div className="mt-7">
            <Suspense fallback={<div className="text-sm text-ink-500">Loading…</div>}>
              <LoginForm />
            </Suspense>
          </div>
        </div>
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
        {hint}
      </div>
      {children}
    </label>
  );
}

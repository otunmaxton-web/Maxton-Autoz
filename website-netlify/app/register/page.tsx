"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Eye, EyeOff, AlertCircle, UserPlus } from "lucide-react";
import { useAuth, authErrorMessage } from "@/lib/authContext";

export default function RegisterPage() {
  const router = useRouter();
  const { register } = useAuth();
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "", phone: "", password: "", confirm: "" });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (form.password.length < 8) { setErr(authErrorMessage("password_too_weak")); return; }
    if (form.password !== form.confirm) { setErr(authErrorMessage("password_mismatch")); return; }
    setBusy(true); setErr("");
    const r = await register({
      first_name: form.firstName,
      last_name: form.lastName,
      email: form.email,
      phone: form.phone,
      password: form.password,
    });
    setBusy(false);
    if (!r.ok) { setErr(authErrorMessage(r.error || "")); return; }
    router.replace("/dashboard");
  }

  return (
    <section className="section bg-ink-50 min-h-[80vh]">
      <div className="container-page max-w-md">
        <div className="card p-7 md:p-8">
          <span className="eyebrow">• Create account</span>
          <h1 className="h2 mt-2 text-navy">Join Maxton.</h1>
          <p className="mt-2 text-sm text-ink-500">Book services, track quotes, and manage your vehicles in one place.</p>
          <form onSubmit={onSubmit} className="mt-7 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="First name" required>
                <input required maxLength={60} value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} placeholder="John" className={inputCls} />
              </Field>
              <Field label="Last name" required>
                <input required maxLength={60} value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} placeholder="Adeyemi" className={inputCls} />
              </Field>
            </div>
            <Field label="Email" required>
              <input required type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" className={inputCls} />
            </Field>
            <Field label="Phone" required>
              <input required maxLength={40} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+234 810 …" className={inputCls} />
            </Field>
            <Field label="Password" required hint="min 8 chars">
              <div className="relative">
                <input required minLength={8} type={show ? "text" : "password"} autoComplete="new-password"
                  value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="••••••••" className={inputCls + " pr-12"} />
                <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-500 hover:text-navy">
                  {show ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </Field>
            <Field label="Confirm password" required>
              <input required minLength={8} type={show ? "text" : "password"} autoComplete="new-password"
                value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })}
                placeholder="••••••••" className={inputCls} />
            </Field>
            {err && (
              <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
                <AlertCircle size={16} className="shrink-0 mt-0.5" /><span>{err}</span>
              </div>
            )}
            <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-60">
              <UserPlus size={14} /> {busy ? "Creating account…" : "Create account"}
            </button>
            <p className="text-[11px] text-ink-500 text-center">
              By creating an account you agree to Maxton&rsquo;s Terms & Privacy Policy.
            </p>
            <p className="text-center text-sm text-ink-500">
              Already a member? <Link href="/login" className="font-bold text-navy underline underline-offset-2">Sign in</Link>
            </p>
          </form>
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
        {hint && <span className="text-[11px] text-ink-500">{hint}</span>}
      </div>
      {children}
    </label>
  );
}

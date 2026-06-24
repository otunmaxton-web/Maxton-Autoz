"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { CheckCircle2, AlertCircle, ChevronRight, Calendar, MapPin, Car, Wrench, Phone } from "lucide-react";
import { SERVICES } from "@/lib/services";
import { useAuth } from "@/lib/authContext";

type Status = "idle" | "submitting" | "success" | "error";

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 40 }, (_, i) => String(CURRENT_YEAR + 1 - i));
const TIMES = [
  "08:00", "09:00", "10:00", "11:00", "12:00",
  "13:00", "14:00", "15:00", "16:00", "17:00", "18:00",
];

function minDate(): string {
  const d = new Date();
  d.setDate(d.getDate());
  return d.toISOString().split("T")[0];
}

export default function BookPage() {
  const [form, setForm] = useState({
    name: "", email: "", phone: "",
    service: SERVICES[0].slug,
    vehicle_make: "", vehicle_model: "", vehicle_year: String(CURRENT_YEAR),
    preferred_date: minDate(), preferred_time: "10:00",
    location: "", notes: "",
  });
  const [status, setStatus] = useState<Status>("idle");
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [bookingId, setBookingId] = useState<string>("");
  const { user, fetchAuthed } = useAuth();

  // Pre-fill identity fields from logged-in user.
  useEffect(() => {
    if (user) setForm((f) => ({
      ...f,
      name: f.name || user.name || "",
      email: f.email || user.email || "",
      phone: f.phone || user.phone || "",
    }));
  }, [user]);

  const upd = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("submitting"); setErrorMsg("");
    try {
      const res = await fetchAuthed("/api/booking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setStatus("error");
        setErrorMsg(data.error || "Submission failed. Please try again.");
        return;
      }
      setBookingId(data.id);
      setStatus("success");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setStatus("error");
      setErrorMsg("Network error. Please check your connection.");
    }
  }

  if (status === "success") {
    return (
      <section className="section bg-ink-50">
        <div className="container-page max-w-3xl">
          <div className="card p-10 md:p-14 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 size={32} />
            </div>
            <h1 className="h2 mt-6 text-navy">Booking received.</h1>
            <p className="mt-4 text-ink-500 text-base md:text-lg">
              Thank you, {form.name.split(" ")[0]}! Our dispatch team will call you within 15 minutes to confirm details and ETA.
            </p>
            <div className="mt-6 inline-flex items-center gap-2 rounded-full bg-navy/5 px-4 py-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-navy/70">Reference</span>
              <span className="text-sm font-extrabold text-navy">{bookingId}</span>
            </div>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/" className="btn-primary">Back to home</Link>
              <a href="tel:+2348109964986" className="btn-ghost"><Phone size={14} /> Call dispatch</a>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="section bg-white">
      <div className="container-page max-w-5xl">
        <nav className="flex items-center gap-1.5 text-[12px] font-semibold text-ink-500">
          <Link href="/" className="hover:text-navy">Home</Link>
          <ChevronRight size={12} />
          <span className="text-navy">Book service</span>
        </nav>

        <div className="mt-6 grid gap-10 lg:grid-cols-12">
          <header className="lg:col-span-5">
            <span className="eyebrow">• Book service</span>
            <h1 className="h1 mt-3 text-navy">Reserve your <span className="text-gold">slot.</span></h1>
            <p className="mt-5 text-ink-500 text-base md:text-lg">
              Choose your service, pick a time, and we&rsquo;ll dispatch a verified pro to you. Confirmation in 15 minutes.
            </p>
            <ul className="mt-8 grid gap-4">
              {[
                { Icon: Calendar, t: "Same-day & scheduled", d: "Book today, tomorrow, or up to 30 days ahead." },
                { Icon: Wrench, t: "Verified pros", d: "Insured, vetted technicians dispatched to your location." },
                { Icon: MapPin, t: "Lagos-wide coverage", d: "Mainland, island, suburbs — we route the nearest pro." },
              ].map(({ Icon, t, d }) => (
                <li key={t} className="flex gap-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy text-white"><Icon size={16} /></div>
                  <div><div className="text-sm font-extrabold text-navy">{t}</div><div className="text-xs text-ink-500 mt-0.5">{d}</div></div>
                </li>
              ))}
            </ul>
            <div className="mt-10 rounded-2xl bg-navy text-white p-6">
              <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/70">Emergency?</div>
              <div className="mt-2 font-display text-xl font-extrabold">Call our 24/7 dispatch</div>
              <a href="tel:+2348109964986" className="mt-4 inline-flex items-center gap-2 rounded-full bg-gold px-5 py-2.5 text-sm font-bold text-navy">
                <Phone size={14} /> +234 810 996 4986
              </a>
            </div>
          </header>

          <form onSubmit={onSubmit} className="lg:col-span-7 card p-6 md:p-8 space-y-5">
            <Row label="Service" required>
              <select value={form.service} onChange={(e) => upd("service", e.target.value)} className={inputCls}>
                {SERVICES.map((s) => (<option key={s.slug} value={s.slug}>{s.name} — from {s.startingAt}</option>))}
              </select>
            </Row>

            <div className="grid gap-5 sm:grid-cols-2">
              <Row label="Full name" required>
                <input required maxLength={120} value={form.name} onChange={(e) => upd("name", e.target.value)} placeholder="John Adeyemi" className={inputCls} />
              </Row>
              <Row label="Phone" required>
                <input required maxLength={40} value={form.phone} onChange={(e) => upd("phone", e.target.value)} placeholder="+234 810 …" className={inputCls} />
              </Row>
            </div>
            <Row label="Email" required>
              <input required type="email" value={form.email} onChange={(e) => upd("email", e.target.value)} placeholder="you@example.com" className={inputCls} />
            </Row>

            <fieldset className="rounded-2xl border border-ink-200 p-5 space-y-4">
              <legend className="px-2 text-[11px] font-bold uppercase tracking-[0.16em] text-navy/70 flex items-center gap-1.5"><Car size={12} /> Vehicle</legend>
              <div className="grid gap-4 sm:grid-cols-3">
                <Row label="Make" required>
                  <input required value={form.vehicle_make} onChange={(e) => upd("vehicle_make", e.target.value)} placeholder="Toyota" className={inputCls} />
                </Row>
                <Row label="Model" required>
                  <input required value={form.vehicle_model} onChange={(e) => upd("vehicle_model", e.target.value)} placeholder="Camry" className={inputCls} />
                </Row>
                <Row label="Year">
                  <select value={form.vehicle_year} onChange={(e) => upd("vehicle_year", e.target.value)} className={inputCls}>
                    {YEARS.map((y) => (<option key={y} value={y}>{y}</option>))}
                  </select>
                </Row>
              </div>
            </fieldset>

            <div className="grid gap-5 sm:grid-cols-2">
              <Row label="Preferred date" required>
                <input required type="date" min={minDate()} value={form.preferred_date} onChange={(e) => upd("preferred_date", e.target.value)} className={inputCls} />
              </Row>
              <Row label="Preferred time">
                <select value={form.preferred_time} onChange={(e) => upd("preferred_time", e.target.value)} className={inputCls}>
                  {TIMES.map((t) => (<option key={t} value={t}>{t}</option>))}
                </select>
              </Row>
            </div>

            <Row label="Service location" required>
              <input required maxLength={240} value={form.location} onChange={(e) => upd("location", e.target.value)} placeholder="Address or landmark, Lagos" className={inputCls} />
            </Row>

            <Row label="Additional notes">
              <textarea rows={4} maxLength={4000} value={form.notes} onChange={(e) => upd("notes", e.target.value)} placeholder="Describe symptoms, requests, or directions (optional)" className={inputCls} />
            </Row>

            {status === "error" && (
              <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-700">
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button type="submit" disabled={status === "submitting"} className="btn-primary w-full disabled:opacity-60">
              {status === "submitting" ? "Booking…" : "Book service"}
            </button>
            <p className="text-[11px] text-ink-500 text-center">By booking, you agree to Maxton&rsquo;s Terms & cancellation policy.</p>
          </form>
        </div>
      </div>
    </section>
  );
}

const inputCls =
  "w-full rounded-xl bg-ink-50 border border-ink-200 px-4 py-3 text-[15px] font-medium text-navy outline-none focus:border-navy transition placeholder:text-ink-400";

function Row({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-navy/70 mb-1.5">
        {label} {required && <span className="text-ember">*</span>}
      </span>
      {children}
    </label>
  );
}

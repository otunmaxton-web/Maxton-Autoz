"use client";
import { useState } from "react";
import { Mail, Phone, MapPin, Send, CheckCircle2, AlertCircle } from "lucide-react";

export default function ContactSection() {
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", email: "", phone: "", topic: "general", message: "" });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.email || !form.message) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await r.json();
      if (!r.ok || !data?.ok) {
        setErr(data?.error || "Could not send. Please try again.");
      } else {
        setSubmitted(true);
      }
    } catch {
      setErr("Network error — please try again in a moment.");
    }
    setBusy(false);
  };

  return (
    <section id="contact" className="section bg-ink-50">
      <div className="container-page">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <span className="eyebrow">• Contact</span>
            <h2 className="h2 mt-3 text-navy">Talk to a human.</h2>
            <p className="mt-4 text-ink-500">
              For partnerships, press, fleet sales or anything else — we usually reply within 2 business hours.
            </p>
            <div className="mt-8 space-y-4">
              {[
                { Icon: Phone, label: "Dispatch hotline", val: "+234 810 996 4986" },
                { Icon: Phone, label: "Alternate line", val: "+234 816 131 6710" },
                { Icon: Mail, label: "General inquiries", val: "hello@maxtonautoz.com" },
                { Icon: MapPin, label: "HQ", val: "Iyana Ipaja, Lagos, Nigeria" },
              ].map(({ Icon, label, val }) => (
                <div key={label} className="flex items-start gap-4">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy text-white">
                    <Icon size={16} />
                  </div>
                  <div>
                    <div className="text-[11px] font-black uppercase tracking-[0.16em] text-ink-500">{label}</div>
                    <div className="text-sm font-bold text-navy mt-0.5">{val}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7">
            {submitted ? (
              <div className="card p-10 text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                  <CheckCircle2 size={28} />
                </div>
                <h3 className="h3 mt-5 text-navy">Message received.</h3>
                <p className="mt-2 text-ink-500">A Maxton teammate will be back to you within 2 business hours.</p>
              </div>
            ) : (
              <form onSubmit={submit} className="card p-7 md:p-8">
                <div className="grid gap-5 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[11px] font-black uppercase tracking-[0.16em] text-ink-500">Full name</span>
                    <input
                      required
                      value={form.name}
                      onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))}
                      className="mt-2 w-full rounded-xl border border-ink-200 bg-white px-4 py-3 text-sm font-medium text-navy outline-none transition focus:border-navy"
                      placeholder="Your name"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-black uppercase tracking-[0.16em] text-ink-500">Email</span>
                    <input
                      required
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm((s) => ({ ...s, email: e.target.value }))}
                      className="mt-2 w-full rounded-xl border border-ink-200 bg-white px-4 py-3 text-sm font-medium text-navy outline-none transition focus:border-navy"
                      placeholder="you@email.com"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-black uppercase tracking-[0.16em] text-ink-500">Phone (optional)</span>
                    <input
                      value={form.phone}
                      onChange={(e) => setForm((s) => ({ ...s, phone: e.target.value }))}
                      className="mt-2 w-full rounded-xl border border-ink-200 bg-white px-4 py-3 text-sm font-medium text-navy outline-none transition focus:border-navy"
                      placeholder="+234 …"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-black uppercase tracking-[0.16em] text-ink-500">Topic</span>
                    <select
                      value={form.topic}
                      onChange={(e) => setForm((s) => ({ ...s, topic: e.target.value }))}
                      className="mt-2 w-full rounded-xl border border-ink-200 bg-white px-4 py-3 text-sm font-medium text-navy outline-none transition focus:border-navy"
                    >
                      <option value="general">General inquiry</option>
                      <option value="fleet">Fleet & corporate</option>
                      <option value="press">Press & media</option>
                      <option value="partner">Partnership</option>
                      <option value="support">Customer support</option>
                    </select>
                  </label>
                </div>
                <label className="block mt-5">
                  <span className="text-[11px] font-black uppercase tracking-[0.16em] text-ink-500">Message</span>
                  <textarea
                    required
                    rows={5}
                    value={form.message}
                    onChange={(e) => setForm((s) => ({ ...s, message: e.target.value }))}
                    className="mt-2 w-full rounded-xl border border-ink-200 bg-white px-4 py-3 text-sm font-medium text-navy outline-none transition focus:border-navy resize-none"
                    placeholder="Tell us how we can help…"
                  />
                </label>
                {err && (
                  <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                    <AlertCircle size={16} />
                    <span>{err}</span>
                  </div>
                )}
                <button type="submit" disabled={busy} className="btn-primary mt-6 w-full !py-4 disabled:opacity-60">
                  {busy ? "Sending…" : "Send message"}
                  <Send size={16} />
                </button>
                <p className="mt-4 text-[11px] text-ink-500 text-center">
                  By submitting you agree to our privacy policy. We never share your details.
                </p>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

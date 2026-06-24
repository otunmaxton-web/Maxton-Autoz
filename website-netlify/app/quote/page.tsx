"use client";
import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { CheckCircle2, AlertCircle, ChevronRight, Upload, X, Camera, Wallet, Clock } from "lucide-react";
import { SERVICES } from "@/lib/services";
import { useAuth } from "@/lib/authContext";

type Status = "idle" | "submitting" | "success" | "error";
const MAX_PHOTOS = 4;
const MAX_FILE_SIZE = 3 * 1024 * 1024; // 3MB per file

async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("Failed to read file"));
    r.readAsDataURL(file);
  });
}

export default function QuotePage() {
  const [form, setForm] = useState({
    name: "", email: "", phone: "",
    service: SERVICES[0].slug,
    vehicle: "", description: "",
  });
  const [photos, setPhotos] = useState<string[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [quoteId, setQuoteId] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { user, fetchAuthed } = useAuth();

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

  async function onPickFiles(e: React.ChangeEvent<HTMLInputElement>) {
    setErrorMsg("");
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    if (photos.length + files.length > MAX_PHOTOS) {
      setErrorMsg(`Maximum ${MAX_PHOTOS} photos allowed.`);
      return;
    }
    try {
      const next: string[] = [];
      for (const f of files) {
        if (!f.type.startsWith("image/")) { setErrorMsg("Only image files allowed."); return; }
        if (f.size > MAX_FILE_SIZE) { setErrorMsg(`Each photo must be under 3MB. "${f.name}" is too large.`); return; }
        next.push(await fileToBase64(f));
      }
      setPhotos((p) => [...p, ...next]);
    } catch {
      setErrorMsg("Failed to read one or more photos.");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function removePhoto(i: number) {
    setPhotos((p) => p.filter((_, idx) => idx !== i));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("submitting"); setErrorMsg("");
    try {
      const res = await fetchAuthed("/api/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, photos }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setStatus("error");
        setErrorMsg(data.error || "Submission failed. Please try again.");
        return;
      }
      setQuoteId(data.id);
      setStatus("success");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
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
            <h1 className="h2 mt-6 text-navy">Quote request received.</h1>
            <p className="mt-4 text-ink-500 text-base md:text-lg">
              Thanks, {form.name.split(" ")[0]}! Our team will review your photos and details, then send a transparent quote to your email within 24 hours.
            </p>
            <div className="mt-6 inline-flex items-center gap-2 rounded-full bg-navy/5 px-4 py-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-navy/70">Reference</span>
              <span className="text-sm font-extrabold text-navy">{quoteId}</span>
            </div>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/" className="btn-primary">Back to home</Link>
              <Link href="/book" className="btn-ghost">Book a service now</Link>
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
          <span className="text-navy">Get a quote</span>
        </nav>

        <div className="mt-6 grid gap-10 lg:grid-cols-12">
          <header className="lg:col-span-5">
            <span className="eyebrow">• Get a quote</span>
            <h1 className="h1 mt-3 text-navy">Transparent <span className="text-gold">pricing.</span></h1>
            <p className="mt-5 text-ink-500 text-base md:text-lg">
              Describe the work, add up to 4 photos, and we&rsquo;ll send a written quote within 24 hours. No obligation, no pressure.
            </p>
            <ul className="mt-8 grid gap-4">
              {[
                { Icon: Camera, t: "Photos help", d: "Show damage, parts, or symptoms — we quote faster and more accurately." },
                { Icon: Wallet, t: "No hidden fees", d: "Quotes include labour, parts, and call-out costs. Approve in one tap." },
                { Icon: Clock, t: "Reply in 24 hours", d: "Most quotes go out the same day. Urgent? Call our dispatch line." },
              ].map(({ Icon, t, d }) => (
                <li key={t} className="flex gap-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy text-white"><Icon size={16} /></div>
                  <div><div className="text-sm font-extrabold text-navy">{t}</div><div className="text-xs text-ink-500 mt-0.5">{d}</div></div>
                </li>
              ))}
            </ul>
          </header>

          <form onSubmit={onSubmit} className="lg:col-span-7 card p-6 md:p-8 space-y-5">
            <Row label="Service" required>
              <select value={form.service} onChange={(e) => upd("service", e.target.value)} className={inputCls}>
                {SERVICES.map((s) => (<option key={s.slug} value={s.slug}>{s.name}</option>))}
              </select>
            </Row>

            <div className="grid gap-5 sm:grid-cols-2">
              <Row label="Full name" required>
                <input required maxLength={120} value={form.name} onChange={(e) => upd("name", e.target.value)} placeholder="Jane Okafor" className={inputCls} />
              </Row>
              <Row label="Phone" required>
                <input required maxLength={40} value={form.phone} onChange={(e) => upd("phone", e.target.value)} placeholder="+234 810 …" className={inputCls} />
              </Row>
            </div>
            <Row label="Email" required>
              <input required type="email" value={form.email} onChange={(e) => upd("email", e.target.value)} placeholder="you@example.com" className={inputCls} />
            </Row>

            <Row label="Vehicle (year, make, model)">
              <input value={form.vehicle} onChange={(e) => upd("vehicle", e.target.value)} placeholder="2019 Toyota Camry" className={inputCls} />
            </Row>

            <Row label="Describe the work needed" required>
              <textarea required rows={5} minLength={5} maxLength={4000} value={form.description} onChange={(e) => upd("description", e.target.value)} placeholder="Symptoms, parts already replaced, urgency, etc." className={inputCls} />
            </Row>

            <div>
              <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-navy/70 mb-2">
                Photos <span className="text-ink-400 font-semibold tracking-normal normal-case">— up to {MAX_PHOTOS}, max 3MB each (optional)</span>
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {photos.map((src, i) => (
                  <div key={i} className="relative aspect-square rounded-xl overflow-hidden border border-ink-200">
                    <Image src={src} alt={`Upload ${i + 1}`} fill sizes="160px" className="object-cover" />
                    <button type="button" onClick={() => removePhoto(i)}
                      className="absolute top-1.5 right-1.5 h-7 w-7 rounded-full bg-white/95 text-rose-600 shadow flex items-center justify-center hover:bg-white"
                      aria-label="Remove photo">
                      <X size={14} />
                    </button>
                  </div>
                ))}
                {photos.length < MAX_PHOTOS && (
                  <label className="aspect-square rounded-xl border-2 border-dashed border-ink-200 hover:border-navy hover:bg-ink-50 flex flex-col items-center justify-center text-ink-500 cursor-pointer transition">
                    <Upload size={20} />
                    <span className="mt-1 text-[11px] font-bold">Add photo</span>
                    <input ref={fileInputRef} type="file" accept="image/*" multiple onChange={onPickFiles} className="hidden" />
                  </label>
                )}
              </div>
            </div>

            {status === "error" && (
              <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-700">
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}
            {errorMsg && status !== "error" && (
              <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
                <AlertCircle size={14} className="shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button type="submit" disabled={status === "submitting"} className="btn-primary w-full disabled:opacity-60">
              {status === "submitting" ? "Sending…" : "Request quote"}
            </button>
            <p className="text-[11px] text-ink-500 text-center">Your details stay private — used only to prepare your quote.</p>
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

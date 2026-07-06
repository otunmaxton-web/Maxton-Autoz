"use client";
/**
 * Multi-step "I'm A Pro" onboarding (Phase 2).
 *
 * 6 steps — identical to the mobile flow. All data POSTs to /api/pro/onboarding
 * on each step; docs post to /api/pro/documents as base64 data URLs.
 *
 * User must be signed in. If not, redirects to /login.
 */
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, Loader2, Upload } from "lucide-react";
import { useAuth } from "@/lib/authContext";

const CATEGORIES = [
  { id: "mobile_mechanic", label: "Mobile Mechanic" },
  { id: "tow_operator", label: "Tow Operator" },
  { id: "battery", label: "Battery Specialist" },
  { id: "lockout", label: "Lockout Specialist" },
  { id: "fuel", label: "Fuel Delivery" },
  { id: "inspection", label: "Vehicle Inspection" },
];

const DOCS = [
  { type: "nin", label: "NIN slip or card", required: true },
  { type: "drivers_license", label: "Driver's License", required: true },
  { type: "proof_of_address", label: "Proof of Address (utility bill, bank statement)", required: true },
  { type: "passport_photo", label: "Passport Photo", required: true },
  { type: "professional_id", label: "Professional / Trade ID (optional)", required: false },
];

type ProMe = { pro: any; profile: any; documents: any[] };

export default function ProApplyPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading, fetchAuthed } = useAuth();
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [me, setMe] = useState<ProMe | null>(null);

  // Form state
  const [form, setForm] = useState({
    address: "", city: "", state: "",
    category: "",
    bank_name: "", account_number: "", account_name: "",
    emergency_contact_name: "", emergency_contact_phone: "",
  });

  const loadMe = useCallback(async () => {
    try {
      const r = await fetchAuthed("/api/pro/me");
      const data = await r.json();
      if (data.ok) {
        setMe(data);
        setForm((f) => ({
          ...f,
          address: data.profile?.address || "",
          city: data.profile?.city || "",
          state: data.profile?.state || "",
          category: data.profile?.category || "",
          bank_name: data.profile?.bankName || "",
          account_number: data.profile?.accountNumber || "",
          account_name: data.profile?.accountName || "",
          emergency_contact_name: data.profile?.emergencyContactName || "",
          emergency_contact_phone: data.profile?.emergencyContactPhone || "",
        }));
        const s = data.profile?.onboardingStep || 0;
        if (s > 0 && s < 6) setStep(s + 1); // resume
      }
    } catch (e: any) { setError(e?.message || "Failed to load"); }
  }, [fetchAuthed]);

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) { router.replace("/login?redirect=/become-a-pro/apply"); return; }
    loadMe();
  }, [isLoading, isAuthenticated, router, loadMe]);

  async function saveStep(patch: any, nextStep: number) {
    setSaving(true); setError(null);
    try {
      const res = await fetchAuthed("/api/pro/onboarding", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...patch, onboarding_step: nextStep - 1 }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setStep(nextStep);
    } catch (e: any) { setError(e?.message || "Save failed"); }
    finally { setSaving(false); }
  }

  async function submitFinal() {
    setSaving(true); setError(null);
    try {
      await fetchAuthed("/api/pro/onboarding", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ onboarding_step: 6 }),
      });
      setStep(7); // "done" screen
    } catch (e: any) { setError(e?.message || "Submit failed"); }
    finally { setSaving(false); }
  }

  async function uploadDoc(docType: string, file: File) {
    if (file.size > 2_500_000) { setError("File is too large (max 2.5 MB)."); return; }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      try {
        const res = await fetchAuthed("/api/pro/documents", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ doc_type: docType, data_url: dataUrl }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        await loadMe();
      } catch (e: any) { setError(e?.message || "Upload failed"); }
    };
    reader.readAsDataURL(file);
  }

  if (isLoading || !isAuthenticated) return null;

  const uploadedDocTypes = new Set((me?.documents || []).map((d: any) => d.doc_type));
  const requiredDocsUploaded = DOCS.filter(d => d.required).every(d => uploadedDocTypes.has(d.type));

  return (
    <>
      <section className="bg-navy text-white">
        <div className="container-page py-12 md:py-16">
          <span className="eyebrow-light">• Become a Pro</span>
          <h1 className="h1 mt-3 text-white max-w-2xl">Apply to Maxton Autoz Pro.</h1>
          <p className="mt-4 text-white/75 max-w-2xl text-sm md:text-base">Six quick steps. Save progress at any time and resume later.</p>

          {/* Progress bar */}
          <div className="mt-6 flex gap-1.5 max-w-xl">
            {[1,2,3,4,5,6].map(n => (
              <div key={n} className={`h-1.5 flex-1 rounded-full ${step >= n ? "bg-gold" : "bg-white/20"}`} />
            ))}
          </div>
          <p className="mt-2 text-xs text-white/60">Step {Math.min(step, 6)} of 6</p>
        </div>
      </section>

      <section className="section bg-ink-50">
        <div className="container-page max-w-2xl">
          <div className="card p-6 md:p-8">
            {error && <div className="mb-4 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</div>}

            {step === 1 && (
              <StepShell title="Your account" hint="We already have your name and email from your profile.">
                <ReadOnlyField label="Full name" value={me?.pro?.name || "—"} />
                <ReadOnlyField label="Email" value={me?.pro?.email || "—"} />
                <ReadOnlyField label="Phone" value={me?.pro?.phone || "—"} />
                <NextBtn onClick={() => setStep(2)} label="Continue" />
              </StepShell>
            )}

            {step === 2 && (
              <StepShell title="Where you're based" hint="So we can dispatch jobs near you.">
                <Field label="Address" value={form.address} onChange={(v) => setForm(f => ({ ...f, address: v }))} />
                <div className="grid grid-cols-2 gap-3">
                  <Field label="City" value={form.city} onChange={(v) => setForm(f => ({ ...f, city: v }))} />
                  <Field label="State" value={form.state} onChange={(v) => setForm(f => ({ ...f, state: v }))} />
                </div>
                <StepNav back={() => setStep(1)} onNext={() => saveStep({ address: form.address, city: form.city, state: form.state }, 3)} saving={saving} disabled={!form.address || !form.city || !form.state} />
              </StepShell>
            )}

            {step === 3 && (
              <StepShell title="Your specialty" hint="Pick the one that best describes what you do.">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {CATEGORIES.map((c) => (
                    <button key={c.id} type="button" onClick={() => setForm(f => ({ ...f, category: c.id }))} className={`text-left px-4 py-3 rounded-xl border transition ${form.category === c.id ? "border-navy bg-navy/5 font-bold text-navy" : "border-ink-200 bg-white text-ink-700 hover:border-navy/30"}`}>{c.label}</button>
                  ))}
                </div>
                <StepNav back={() => setStep(2)} onNext={() => saveStep({ category: form.category }, 4)} saving={saving} disabled={!form.category} />
              </StepShell>
            )}

            {step === 4 && (
              <StepShell title="Upload your documents" hint="We'll review these within 72 hours.">
                <div className="space-y-3">
                  {DOCS.map((d) => {
                    const uploaded = me?.documents?.find((x: any) => x.doc_type === d.type);
                    return (
                      <div key={d.type} className="rounded-xl border border-ink-200 bg-white p-3">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <div className="text-sm font-bold text-navy">{d.label}{d.required ? <span className="text-red-600"> *</span> : null}</div>
                            {uploaded && <div className="text-[11px] uppercase tracking-[0.1em] mt-1 font-bold text-emerald-700"><Check size={11} className="inline" /> {uploaded.status}</div>}
                          </div>
                          <label className="inline-flex items-center gap-2 rounded-full bg-navy text-white px-3 py-1.5 text-xs font-bold cursor-pointer hover:bg-navy/90">
                            <Upload size={12} /> {uploaded ? "Replace" : "Upload"}
                            <input type="file" accept="image/*,application/pdf" onChange={(e) => e.target.files?.[0] && uploadDoc(d.type, e.target.files[0])} className="hidden" />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <StepNav back={() => setStep(3)} onNext={() => saveStep({}, 5)} saving={saving} disabled={!requiredDocsUploaded} />
              </StepShell>
            )}

            {step === 5 && (
              <StepShell title="Bank details" hint="For weekly payouts. Paystack cashout coming in the next release.">
                <Field label="Bank name" value={form.bank_name} onChange={(v) => setForm(f => ({ ...f, bank_name: v }))} />
                <Field label="Account number" value={form.account_number} onChange={(v) => setForm(f => ({ ...f, account_number: v.replace(/\D/g, "").slice(0, 10) }))} />
                <Field label="Account name (as it appears on statements)" value={form.account_name} onChange={(v) => setForm(f => ({ ...f, account_name: v }))} />
                <StepNav back={() => setStep(4)} onNext={() => saveStep({ bank_name: form.bank_name, account_number: form.account_number, account_name: form.account_name }, 6)} saving={saving} disabled={!form.bank_name || !form.account_number || !form.account_name} />
              </StepShell>
            )}

            {step === 6 && (
              <StepShell title="Emergency contact" hint="Someone we can reach if we can't reach you.">
                <Field label="Contact name" value={form.emergency_contact_name} onChange={(v) => setForm(f => ({ ...f, emergency_contact_name: v }))} />
                <Field label="Contact phone" value={form.emergency_contact_phone} onChange={(v) => setForm(f => ({ ...f, emergency_contact_phone: v }))} />
                <div className="mt-4 rounded-xl bg-navy/5 border border-navy/20 p-4 text-sm text-ink-700">By submitting you confirm all information is accurate. False documents may result in permanent account suspension.</div>
                <StepNav back={() => setStep(5)} onNext={async () => { await saveStep({ emergency_contact_name: form.emergency_contact_name, emergency_contact_phone: form.emergency_contact_phone }, 6); await submitFinal(); }} saving={saving} disabled={!form.emergency_contact_name || !form.emergency_contact_phone} finalStep />
              </StepShell>
            )}

            {step === 7 && (
              <div className="text-center py-8">
                <div className="mx-auto w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center"><Check size={30} className="text-emerald-700" /></div>
                <h2 className="font-display text-2xl font-black text-navy mt-4">Submitted for review 🎉</h2>
                <p className="mt-3 text-sm text-ink-700 max-w-md mx-auto">Our team will verify your documents within 72 hours. You'll get an email as soon as your account is approved. In the meantime, download the Maxton Autoz app to prepare.</p>
                <div className="mt-6 flex gap-3 justify-center">
                  <Link href="/dashboard" className="btn-primary">Go to dashboard</Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  );
}

function StepShell({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <>
      <h2 className="font-display text-xl md:text-2xl font-black text-navy">{title}</h2>
      <p className="mt-2 text-sm text-ink-500">{hint}</p>
      <div className="mt-5 space-y-3">{children}</div>
    </>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-500">{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} className="mt-1 w-full rounded-xl border border-ink-200 bg-white px-4 py-2.5 text-sm text-navy focus:outline-none focus:ring-2 focus:ring-navy/20" />
    </label>
  );
}

function ReadOnlyField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-500">{label}</div>
      <div className="mt-1 rounded-xl border border-ink-200 bg-ink-50 px-4 py-2.5 text-sm text-navy">{value}</div>
    </div>
  );
}

function NextBtn({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} className="mt-4 btn-primary w-full justify-center">{label} <ArrowRight size={14} /></button>
  );
}

function StepNav({ back, onNext, saving, disabled, finalStep }: { back: () => void; onNext: () => void; saving: boolean; disabled?: boolean; finalStep?: boolean }) {
  return (
    <div className="mt-5 flex gap-3">
      <button onClick={back} disabled={saving} className="flex-1 rounded-full border border-ink-200 bg-white text-navy px-4 py-2.5 text-sm font-bold hover:bg-ink-50 disabled:opacity-60 inline-flex items-center justify-center gap-2"><ArrowLeft size={14}/> Back</button>
      <button onClick={onNext} disabled={saving || disabled} className="flex-1 rounded-full bg-navy hover:bg-navy/90 text-white px-4 py-2.5 text-sm font-bold disabled:opacity-60 inline-flex items-center justify-center gap-2">{saving ? <Loader2 size={14} className="animate-spin" /> : finalStep ? <>Submit application <Check size={14}/></> : <>Continue <ArrowRight size={14}/></>}</button>
    </div>
  );
}

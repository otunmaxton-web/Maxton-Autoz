"use client";
import Link from "next/link";
import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Car, Plus, Pencil, Trash2, X, AlertCircle, ChevronLeft, Save } from "lucide-react";
import { useAuth, authErrorMessage } from "@/lib/authContext";
import { SkeletonList, EmptyState } from "@/components/ui/States";

type Vehicle = {
  id: string;
  make: string;
  model: string;
  year: string;
  plate: string;
  color: string;
  notes: string;
  created_at: string;
  updated_at: string;
};

type FormState = { id?: string; make: string; model: string; year: string; plate: string; color: string; notes: string };
const EMPTY: FormState = { make: "", model: "", year: "", plate: "", color: "", notes: "" };

export default function VehiclesPage() {
  const router = useRouter();
  const { isLoading, isAuthenticated, fetchAuthed } = useAuth();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [edit, setEdit] = useState<FormState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (!isLoading && !isAuthenticated) router.replace("/login?redirect=/dashboard/vehicles"); }, [isLoading, isAuthenticated, router]);

  const load = useCallback(async () => {
    setLoading(true); setErr("");
    try {
      const res = await fetchAuthed("/api/vehicles");
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) setErr(authErrorMessage(String(data.error || "")));
      else setVehicles(data.vehicles || []);
    } catch { setErr("Network error."); }
    finally { setLoading(false); }
  }, [fetchAuthed]);

  useEffect(() => { if (isAuthenticated) load(); }, [isAuthenticated, load]);

  async function onSave() {
    if (!edit) return;
    if (!edit.make.trim() || !edit.model.trim()) { setErr("Make and model are required."); return; }
    setBusy(true); setErr("");
    try {
      const isUpdate = !!edit.id;
      const url = isUpdate ? `/api/vehicles?id=${encodeURIComponent(edit.id!)}` : "/api/vehicles";
      const res = await fetchAuthed(url, {
        method: isUpdate ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          make: edit.make.trim(), model: edit.model.trim(), year: edit.year.trim(),
          plate: edit.plate.trim(), color: edit.color.trim(), notes: edit.notes.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) { setErr(authErrorMessage(String(data.error || ""))); setBusy(false); return; }
      setEdit(null);
      await load();
    } catch { setErr("Network error."); }
    finally { setBusy(false); }
  }

  async function onDelete(v: Vehicle) {
    if (!confirm(`Remove ${v.year} ${v.make} ${v.model}?`)) return;
    try {
      const res = await fetchAuthed(`/api/vehicles?id=${encodeURIComponent(v.id)}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) { setErr(authErrorMessage(String(data.error || ""))); return; }
      await load();
    } catch { setErr("Network error."); }
  }

  if (isLoading || !isAuthenticated) {
    return <section className="section bg-ink-50"><div className="container-page"><p className="text-sm text-ink-500">Loading…</p></div></section>;
  }

  return (
    <section className="section bg-ink-50 min-h-[80vh]">
      <div className="container-page max-w-5xl">
        <VehicleCrumbs current="My vehicles" />
        <div className="mt-6 flex items-end justify-between gap-4 flex-wrap">
          <div>
            <span className="eyebrow">• Dashboard</span>
            <h1 className="h2 mt-2 text-navy">My vehicles.</h1>
            <p className="mt-2 text-sm text-ink-500">Add the cars you own — we&rsquo;ll pre-fill bookings and quotes for you.</p>
          </div>
          <button onClick={() => setEdit({ ...EMPTY })} className="btn-primary"><Plus size={14} /> Add vehicle</button>
        </div>

        {err && (
          <div className="mt-6 flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
            <AlertCircle size={16} className="shrink-0 mt-0.5" /><span>{err}</span>
          </div>
        )}

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {loading ? (
            <div className="col-span-2"><SkeletonList count={4} /></div>
          ) : vehicles.length === 0 ? (
            <div className="col-span-2">
              <EmptyState
                icon={<Car size={32} />}
                title="No vehicles yet."
                description="Add your first vehicle to speed up bookings and quotes."
                action={
                  <button onClick={() => setEdit({ ...EMPTY })} className="btn-primary">
                    <Plus size={14} /> Add vehicle
                  </button>
                }
              />
            </div>
          ) : (
            vehicles.map((v) => (
              <div key={v.id} className="card p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-navy text-white"><Car size={18} /></div>
                    <div>
                      <div className="text-base font-extrabold text-navy">{v.year && `${v.year} `}{v.make} {v.model}</div>
                      <div className="mt-0.5 text-xs text-ink-500">
                        {[v.plate && `Plate: ${v.plate}`, v.color && `Color: ${v.color}`].filter(Boolean).join(" · ") || "—"}
                      </div>
                      {v.notes && <p className="mt-2 text-xs text-ink-500 line-clamp-2">{v.notes}</p>}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => setEdit({ id: v.id, make: v.make, model: v.model, year: v.year, plate: v.plate, color: v.color, notes: v.notes })}
                      aria-label="Edit" className="h-8 w-8 grid place-items-center rounded-full text-ink-500 hover:bg-ink-100"><Pencil size={14} /></button>
                    <button onClick={() => onDelete(v)} aria-label="Delete" className="h-8 w-8 grid place-items-center rounded-full text-rose-600 hover:bg-rose-50"><Trash2 size={14} /></button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {edit && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-navy/40 backdrop-blur-sm p-4" onClick={() => setEdit(null)}>
          <div className="card w-full max-w-lg p-6 md:p-7" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="h3 text-navy">{edit.id ? "Edit vehicle" : "Add vehicle"}</h2>
              <button onClick={() => setEdit(null)} className="h-9 w-9 grid place-items-center rounded-full text-ink-500 hover:bg-ink-100"><X size={16} /></button>
            </div>
            <div className="mt-5 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Make" required><input value={edit.make} onChange={(e) => setEdit({ ...edit, make: e.target.value })} placeholder="Toyota" className={inputCls} /></Field>
                <Field label="Model" required><input value={edit.model} onChange={(e) => setEdit({ ...edit, model: e.target.value })} placeholder="Camry" className={inputCls} /></Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Year"><input maxLength={4} value={edit.year} onChange={(e) => setEdit({ ...edit, year: e.target.value })} placeholder="2019" className={inputCls} /></Field>
                <Field label="Plate"><input maxLength={20} value={edit.plate} onChange={(e) => setEdit({ ...edit, plate: e.target.value })} placeholder="ABC-123" className={inputCls} /></Field>
                <Field label="Color"><input maxLength={30} value={edit.color} onChange={(e) => setEdit({ ...edit, color: e.target.value })} placeholder="Silver" className={inputCls} /></Field>
              </div>
              <Field label="Notes"><textarea rows={3} maxLength={1000} value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} placeholder="VIN, service history, preferences…" className={inputCls} /></Field>
            </div>
            <div className="mt-6 flex gap-2 justify-end">
              <button onClick={() => setEdit(null)} className="btn-ghost">Cancel</button>
              <button onClick={onSave} disabled={busy} className="btn-primary disabled:opacity-60">
                <Save size={14} /> {busy ? "Saving…" : edit.id ? "Save changes" : "Add vehicle"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

const inputCls = "w-full rounded-xl bg-ink-50 border border-ink-200 px-4 py-3 text-[15px] font-medium text-navy outline-none focus:border-navy transition placeholder:text-ink-400";
function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-navy/70 mb-1.5">{label}{required && <span className="text-ember"> *</span>}</span>
      {children}
    </label>
  );
}

function VehicleCrumbs({ current }: { current: string }) {
  return (
    <nav className="flex items-center gap-1.5 text-[12px] font-semibold text-ink-500">
      <Link href="/dashboard" className="hover:text-navy inline-flex items-center gap-1"><ChevronLeft size={12} /> Dashboard</Link>
      <span className="text-ink-300">/</span>
      <span className="text-navy">{current}</span>
    </nav>
  );
}

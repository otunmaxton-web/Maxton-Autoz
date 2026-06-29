"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/authContext";
import { uploadToCloudinary, cloudinaryTransform } from "@/lib/cloudinary";

/**
 * Admin Services CMS (Phase 3 mandate).
 *
 * Single-page console wired to the Phase 1 CRUD endpoints:
 *
 *   GET    /api/v2/services                          load full hierarchy
 *   POST   /api/admin/services                       create category or sub
 *   PATCH  /api/admin/services?id=N                  update any field
 *   DELETE /api/admin/services?id=N                  delete (cascades)
 *   POST   /api/admin/services/toggle?id=N           flip is_active
 *   POST   /api/admin/services/reorder               bulk display_order
 *   POST   /api/admin/services/features?id=N         replace features list
 *
 * UX:
 *   - Categories table with toggle / up-down reorder / edit / delete
 *   - Expand a category to manage its sub-services inline
 *   - Modal form for create/edit (both category and sub variants)
 *   - Features modal per sub-service (add/remove rows, save replaces all)
 *   - Optimistic updates with revert on failure
 */

type Sub = {
  id: string; slug: string; parent_slug: string; category: string;
  name: string; short_description: string; description: string; icon: string;
  image_url: string; base_price_kobo: number | null; min_price_kobo: number | null;
  max_price_kobo: number | null; weekly_price_kobo: number | null;
  monthly_price_kobo: number | null; custom_quote: boolean;
  estimated_duration_min: number | null; is_active: boolean; display_order: number;
  features?: string[];
};
type Cat = {
  id: string; slug: string; category: string; name: string;
  short_description: string; description: string; icon: string; image_url: string;
  is_active: boolean; display_order: number;
  subservices: Sub[];
};

const naira = (k: number | null) => (k == null ? "—" : `₦${(k / 100).toLocaleString()}`);

export default function AdminServicesPage() {
  const { fetchAuthed, isAuthenticated, user, isLoading } = useAuth();
  const [cats, setCats] = useState<Cat[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<{ kind: "cat" | "sub"; parentSlug?: string; data: Partial<Sub> & Partial<Cat> } | null>(null);
  const [features, setFeatures] = useState<{ sub: Sub; list: string[] } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetchAuthed("/api/v2/services");
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(String(j.error || "failed"));
      setCats(j.services || []);
      setErr("");
    } catch (e: any) {
      setErr(String(e?.message || "Could not load"));
    } finally {
      setLoading(false);
    }
  }, [fetchAuthed]);
  useEffect(() => { if (isAuthenticated) load(); }, [isAuthenticated, load]);

  // ── access gate ──
  if (isLoading) return <Center>Loading…</Center>;
  if (!isAuthenticated || !user) return <Center><h1 className="text-2xl font-bold">Sign in required</h1><Link href="/login" className="mt-3 inline-block bg-slate-900 text-white px-5 py-2.5 rounded-full font-semibold">Sign in</Link></Center>;
  if (!["admin", "super_admin"].includes(user.role)) return <Center><h1 className="text-2xl font-bold">403 — Not authorized</h1><p className="text-slate-600 mt-2">Your account ({user.role}) cannot access the services CMS.</p></Center>;

  // ── actions ──
  const reqJson = async (url: string, init?: RequestInit) => {
    const r = await fetchAuthed(url, { headers: { "Content-Type": "application/json", ...(init?.headers || {}) }, ...init });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.ok === false) throw new Error(String(j.error || r.statusText));
    return j;
  };

  const toggle = async (id: string) => {
    setBusy(true);
    try { await reqJson(`/api/admin/services/toggle?id=${id}`, { method: "POST" }); await load(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const del = async (id: string, slug: string, isCategory: boolean) => {
    if (!confirm(`Delete ${isCategory ? "category" : "service"} "${slug}"?${isCategory ? " All sub-services will also be removed." : ""}`)) return;
    setBusy(true);
    try { await reqJson(`/api/admin/services?id=${id}`, { method: "DELETE" }); await load(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const move = async (list: { id: string; display_order: number }[], idx: number, dir: -1 | 1) => {
    const swap = idx + dir;
    if (swap < 0 || swap >= list.length) return;
    const reordered = list.map((it, i) => {
      if (i === idx) return { id: it.id, display_order: list[swap].display_order };
      if (i === swap) return { id: it.id, display_order: it.display_order };
      return { id: it.id, display_order: it.display_order };
    });
    // Simpler: just swap their display_order values.
    const a = list[idx]; const b = list[swap];
    setBusy(true);
    try {
      await reqJson("/api/admin/services/reorder", {
        method: "POST",
        body: JSON.stringify({ items: [{ id: Number(a.id), display_order: b.display_order }, { id: Number(b.id), display_order: a.display_order }] }),
      });
      await load();
    } catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
    void reordered;
  };
  const save = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      const d: any = editing.data;
      const body: any = {
        slug: d.slug, parent_slug: editing.kind === "sub" ? editing.parentSlug : null,
        category: d.category, name: d.name,
        short_description: d.short_description ?? "", description: d.description ?? "",
        icon: d.icon ?? "", image_url: d.image_url ?? "",
        base_price_kobo: d.base_price_kobo ?? null, min_price_kobo: d.min_price_kobo ?? null,
        max_price_kobo: d.max_price_kobo ?? null, weekly_price_kobo: d.weekly_price_kobo ?? null,
        monthly_price_kobo: d.monthly_price_kobo ?? null, custom_quote: !!d.custom_quote,
        booking_fields: Array.isArray(d.booking_fields) ? d.booking_fields : [],
        estimated_duration_min: d.estimated_duration_min ?? null,
        is_active: d.is_active ?? true, display_order: d.display_order ?? 0,
      };
      if (d.id) {
        await reqJson(`/api/admin/services?id=${d.id}`, { method: "PATCH", body: JSON.stringify(body) });
      } else {
        await reqJson("/api/admin/services", { method: "POST", body: JSON.stringify(body) });
      }
      setEditing(null);
      await load();
    } catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
  };
  const saveFeatures = async () => {
    if (!features) return;
    setBusy(true);
    try {
      await reqJson(`/api/admin/services/features?id=${features.sub.id}`, {
        method: "POST",
        body: JSON.stringify({ features: features.list.filter((f) => f.trim()) }),
      });
      setFeatures(null);
      await load();
    } catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Services CMS</h1>
            <p className="text-sm text-slate-500">Manage categories, sub-services, prices, and features — changes are live immediately.</p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/admin/reviews"
              className="px-4 py-2 rounded-full text-sm font-semibold border border-slate-300 text-slate-700 hover:bg-slate-50"
            >
              Moderate reviews →
            </Link>
            <button onClick={() => setEditing({ kind: "cat", data: { is_active: true } })} className="bg-slate-900 text-white px-4 py-2 rounded-full text-sm font-semibold">+ New category</button>
            <button
              onClick={async () => {
                if (!confirm("Re-seed the catalog from the static seed file? Existing categories will be upserted, features hard-reset.")) return;
                setBusy(true);
                try { await reqJson("/api/admin/services/seed", { method: "POST" }); await load(); }
                catch (e: any) { setErr(e.message); }
                finally { setBusy(false); }
              }}
              className="border border-slate-300 px-4 py-2 rounded-full text-sm font-semibold"
            >
              Re-seed
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-6 space-y-4">
        {err && <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm flex justify-between"><span>{err}</span><button onClick={() => setErr("")} className="font-bold">×</button></div>}
        {loading ? (
          <div className="text-slate-400 py-12 text-center">Loading…</div>
        ) : cats.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
            <h2 className="font-bold text-lg mb-2">No categories yet</h2>
            <p className="text-slate-500 text-sm">Click <strong>+ New category</strong> or <strong>Re-seed</strong> to bootstrap.</p>
          </div>
        ) : (
          cats.map((c, i) => {
            const isExpanded = expanded.has(c.id);
            return (
              <section key={c.id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <header className="flex items-center gap-3 px-5 py-3 border-b border-slate-100">
                  <button onClick={() => setExpanded((s) => { const n = new Set(s); n.has(c.id) ? n.delete(c.id) : n.add(c.id); return n; })} className="w-7 h-7 grid place-items-center rounded-full hover:bg-slate-100">{isExpanded ? "▾" : "▸"}</button>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold truncate flex items-center gap-2">
                      {c.name}
                      {!c.is_active && <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">DISABLED</span>}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 truncate">{c.short_description} · <code className="bg-slate-100 px-1 rounded">{c.slug}</code> · {c.subservices.length} subs</div>
                  </div>
                  <div className="flex gap-1">
                    <IconBtn disabled={i === 0 || busy} onClick={() => move(cats.map((cc) => ({ id: cc.id, display_order: cc.display_order })), i, -1)} title="Move up">↑</IconBtn>
                    <IconBtn disabled={i === cats.length - 1 || busy} onClick={() => move(cats.map((cc) => ({ id: cc.id, display_order: cc.display_order })), i, 1)} title="Move down">↓</IconBtn>
                    <IconBtn disabled={busy} onClick={() => toggle(c.id)} title={c.is_active ? "Disable" : "Enable"}>{c.is_active ? "✓" : "○"}</IconBtn>
                    <IconBtn disabled={busy} onClick={() => setEditing({ kind: "cat", data: c })} title="Edit">✎</IconBtn>
                    <IconBtn disabled={busy} onClick={() => del(c.id, c.slug, true)} title="Delete" className="hover:bg-red-50 hover:text-red-700">🗑</IconBtn>
                  </div>
                </header>

                {isExpanded && (
                  <div className="bg-slate-50/60">
                    {c.subservices.length === 0 ? (
                      <div className="px-5 py-6 text-center text-sm text-slate-400">No sub-services yet.</div>
                    ) : c.subservices.map((s, j) => (
                      <div key={s.id} className="flex items-center gap-3 px-5 py-3 border-t border-slate-100">
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-sm flex items-center gap-2 flex-wrap">
                            {s.name}
                            {s.custom_quote && <span className="text-[10px] font-bold bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded">QUOTE</span>}
                            {!s.is_active && <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">OFF</span>}
                            {(s.features?.length ?? 0) > 0 && <span className="text-[10px] text-slate-500">· {s.features?.length} features</span>}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">{s.min_price_kobo && s.max_price_kobo ? `${naira(s.min_price_kobo)} – ${naira(s.max_price_kobo)}` : naira(s.base_price_kobo)} · {s.estimated_duration_min ? `${s.estimated_duration_min}m` : "—"} · <code className="bg-white border border-slate-200 px-1 rounded">{s.slug}</code></div>
                        </div>
                        <div className="flex gap-1">
                          <IconBtn disabled={j === 0 || busy} onClick={() => move(c.subservices.map((ss) => ({ id: ss.id, display_order: ss.display_order })), j, -1)} title="Move up">↑</IconBtn>
                          <IconBtn disabled={j === c.subservices.length - 1 || busy} onClick={() => move(c.subservices.map((ss) => ({ id: ss.id, display_order: ss.display_order })), j, 1)} title="Move down">↓</IconBtn>
                          <IconBtn disabled={busy} onClick={() => toggle(s.id)} title={s.is_active ? "Disable" : "Enable"}>{s.is_active ? "✓" : "○"}</IconBtn>
                          <IconBtn disabled={busy} onClick={() => setFeatures({ sub: s, list: [...(s.features || []), ""] })} title="Features">★</IconBtn>
                          <IconBtn disabled={busy} onClick={() => setEditing({ kind: "sub", parentSlug: c.slug, data: s })} title="Edit">✎</IconBtn>
                          <IconBtn disabled={busy} onClick={() => del(s.id, s.slug, false)} title="Delete" className="hover:bg-red-50 hover:text-red-700">🗑</IconBtn>
                        </div>
                      </div>
                    ))}
                    <div className="px-5 py-3 border-t border-slate-100">
                      <button onClick={() => setEditing({ kind: "sub", parentSlug: c.slug, data: { category: c.category, is_active: true } })} className="text-sm font-semibold text-slate-700 hover:text-slate-900">+ Add sub-service to “{c.name}”</button>
                    </div>
                  </div>
                )}
              </section>
            );
          })
        )}
      </main>

      {/* Edit / create modal */}
      {editing && (
        <Modal title={`${editing.data.id ? "Edit" : "New"} ${editing.kind === "cat" ? "category" : "sub-service"}`} onClose={() => setEditing(null)} wide>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Slug *" required>
              <input className={inputCls} disabled={!!editing.data.id} value={editing.data.slug || ""} onChange={(e) => setEditing((p) => p && { ...p, data: { ...p.data, slug: e.target.value } })} />
            </Field>
            <Field label="Name *" required>
              <input className={inputCls} value={editing.data.name || ""} onChange={(e) => setEditing((p) => p && { ...p, data: { ...p.data, name: e.target.value } })} />
            </Field>
            <Field label="Category (group)"><input className={inputCls} value={editing.data.category || ""} onChange={(e) => setEditing((p) => p && { ...p, data: { ...p.data, category: e.target.value } })} /></Field>
            <Field label="Icon (Ionicons name)"><input className={inputCls} placeholder="wrench / truck / battery-charging / car / circle" value={editing.data.icon || ""} onChange={(e) => setEditing((p) => p && { ...p, data: { ...p.data, icon: e.target.value } })} /></Field>
            <Field label="Short description" className="sm:col-span-2"><input className={inputCls} value={editing.data.short_description || ""} onChange={(e) => setEditing((p) => p && { ...p, data: { ...p.data, short_description: e.target.value } })} /></Field>
            <Field label="Full description" className="sm:col-span-2"><textarea rows={3} className={inputCls} value={editing.data.description || ""} onChange={(e) => setEditing((p) => p && { ...p, data: { ...p.data, description: e.target.value } })} /></Field>
            <Field label="Image" className="sm:col-span-2">
              <ImageUploadField
                value={editing.data.image_url || ""}
                onChange={(url) => setEditing((p) => p && { ...p, data: { ...p.data, image_url: url } })}
                onError={(m) => setErr(m)}
              />
            </Field>

            {editing.kind === "sub" && (
              <>
                <Field label="Base price (kobo)"><NumInput value={editing.data.base_price_kobo} onChange={(v) => setEditing((p) => p && { ...p, data: { ...p.data, base_price_kobo: v } })} /></Field>
                <Field label="Estimated duration (minutes)"><NumInput value={editing.data.estimated_duration_min} onChange={(v) => setEditing((p) => p && { ...p, data: { ...p.data, estimated_duration_min: v } })} /></Field>
                <Field label="Min price (kobo)"><NumInput value={editing.data.min_price_kobo} onChange={(v) => setEditing((p) => p && { ...p, data: { ...p.data, min_price_kobo: v } })} /></Field>
                <Field label="Max price (kobo)"><NumInput value={editing.data.max_price_kobo} onChange={(v) => setEditing((p) => p && { ...p, data: { ...p.data, max_price_kobo: v } })} /></Field>
                <Field label="Weekly price (kobo)"><NumInput value={editing.data.weekly_price_kobo} onChange={(v) => setEditing((p) => p && { ...p, data: { ...p.data, weekly_price_kobo: v } })} /></Field>
                <Field label="Monthly price (kobo)"><NumInput value={editing.data.monthly_price_kobo} onChange={(v) => setEditing((p) => p && { ...p, data: { ...p.data, monthly_price_kobo: v } })} /></Field>
                <label className="flex items-center gap-2 sm:col-span-2 text-sm">
                  <input type="checkbox" checked={!!editing.data.custom_quote} onChange={(e) => setEditing((p) => p && { ...p, data: { ...p.data, custom_quote: e.target.checked } })} />
                  Force “Custom Quote Required” (ignore price columns)
                </label>
                <Field label="Booking form fields (JSON array)" className="sm:col-span-2">
                  <BookingFieldsEditor
                    value={(editing.data as any).booking_fields ?? []}
                    onChange={(v) => setEditing((p) => p && { ...p, data: { ...p.data, booking_fields: v } as any })}
                    onError={(m) => setErr(m)}
                  />
                </Field>
                {/* A.2 — Gallery image URLs (Cloudinary). Stored as a JSONB string[]. */}
                <Field label="Gallery images" className="sm:col-span-2">
                  <GalleryEditor
                    value={(editing.data as any).gallery_images ?? []}
                    onChange={(v) => setEditing((p) => p && { ...p, data: { ...p.data, gallery_images: v } as any })}
                    onError={(m) => setErr(m)}
                  />
                </Field>
                {/* A.2 — FAQs editor (only meaningful for existing sub-services where slug is set). */}
                {editing.data.slug ? (
                  <Field label="FAQs (Q&A)" className="sm:col-span-2">
                    <FaqsEditor slug={editing.data.slug} onError={(m) => setErr(m)} />
                  </Field>
                ) : null}
              </>
            )}
            <label className="flex items-center gap-2 sm:col-span-2 text-sm">
              <input type="checkbox" checked={editing.data.is_active !== false} onChange={(e) => setEditing((p) => p && { ...p, data: { ...p.data, is_active: e.target.checked } })} />
              Active
            </label>
          </div>
          <div className="flex gap-2 mt-5">
            <button onClick={save} disabled={busy || !editing.data.slug || !editing.data.name} className="flex-1 bg-slate-900 text-white py-2.5 rounded-full font-semibold disabled:opacity-50">{busy ? "Saving…" : "Save"}</button>
            <button onClick={() => setEditing(null)} className="px-5 py-2.5 rounded-full border border-slate-300">Cancel</button>
          </div>
        </Modal>
      )}

      {/* Features modal */}
      {features && (
        <Modal title={`Features for “${features.sub.name}”`} onClose={() => setFeatures(null)}>
          <div className="space-y-2">
            {features.list.map((f, idx) => (
              <div key={idx} className="flex gap-2">
                <input value={f} onChange={(e) => setFeatures((p) => p && { ...p, list: p.list.map((x, i) => i === idx ? e.target.value : x) })} placeholder={`Feature ${idx + 1}`} className={inputCls} />
                <button onClick={() => setFeatures((p) => p && { ...p, list: p.list.filter((_, i) => i !== idx) })} className="px-3 rounded-full border border-slate-300 text-slate-500">×</button>
              </div>
            ))}
            <button onClick={() => setFeatures((p) => p && { ...p, list: [...p.list, ""] })} className="text-sm font-semibold text-slate-700">+ Add feature</button>
          </div>
          <div className="flex gap-2 mt-5">
            <button onClick={saveFeatures} disabled={busy} className="flex-1 bg-slate-900 text-white py-2.5 rounded-full font-semibold disabled:opacity-50">{busy ? "Saving…" : "Replace features"}</button>
            <button onClick={() => setFeatures(null)} className="px-5 py-2.5 rounded-full border border-slate-300">Cancel</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

const inputCls = "w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white";

function Field({ label, required, className, children }: { label: string; required?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <label className={`block text-xs font-bold text-slate-600 uppercase tracking-wide ${className || ""}`}>
      {label}{required && <span className="text-red-500">*</span>}
      <div className="mt-1 normal-case font-normal text-slate-900 tracking-normal">{children}</div>
    </label>
  );
}
function NumInput({ value, onChange }: { value: number | null | undefined; onChange: (v: number | null) => void }) {
  const [s, setS] = useState(value == null ? "" : String(value));
  useEffect(() => { setS(value == null ? "" : String(value)); }, [value]);
  return <input className={inputCls} type="number" value={s} onChange={(e) => { setS(e.target.value); const n = Number(e.target.value); onChange(e.target.value === "" || Number.isNaN(n) ? null : n); }} />;
}
function IconBtn({ children, onClick, disabled, title, className }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; title?: string; className?: string }) {
  return <button onClick={onClick} disabled={disabled} title={title} className={`w-8 h-8 grid place-items-center rounded-full border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-sm ${className || ""}`}>{children}</button>;
}
function Modal({ title, children, onClose, wide }: { title: string; children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  return (
    <div className="fixed inset-0 bg-black/40 z-50 grid place-items-center px-4 py-8 overflow-y-auto" onClick={onClose}>
      <div className={`bg-white rounded-2xl p-6 w-full ${wide ? "max-w-2xl" : "max-w-md"} shadow-2xl`} onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-bold mb-4">{title}</h3>
        {children}
      </div>
    </div>
  );
}
function Center({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-slate-50 grid place-items-center text-center px-4"><div className="max-w-md">{children}</div></div>;
}

/**
 * BookingFieldsEditor (Phase 5).
 *
 * Edits the JSONB `booking_fields` array on a sub-service. Stored shape:
 *   [{ key, label, type: "text"|"number"|"select"|"date"|"textarea",
 *      required?: boolean, placeholder?: string, options?: string[] }]
 *
 * Implementation note: we ship a JSON textarea with live validation. A
 * row-based form-builder UI is a Phase 6 polish item -- for now the JSON
 * shape is small enough that hand-editing is fine, and the textarea
 * shows a sensible default when the array is empty.
 */
function BookingFieldsEditor({ value, onChange, onError }: { value: unknown[]; onChange: (v: unknown[]) => void; onError: (msg: string) => void }) {
  const initial = JSON.stringify(value && Array.isArray(value) && value.length > 0 ? value : [], null, 2);
  const [text, setText] = useState(initial);
  const [parseErr, setParseErr] = useState("");

  // Keep textarea in sync if the value changes externally (e.g. after re-load).
  useEffect(() => { setText(JSON.stringify(value && Array.isArray(value) ? value : [], null, 2)); }, [value]);

  const onBlur = () => {
    if (text.trim() === "" || text.trim() === "[]") { setParseErr(""); onChange([]); return; }
    try {
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) throw new Error("Must be a JSON array");
      // Light shape check: each item must have key + label + type.
      for (const f of parsed) {
        if (!f || typeof f !== "object") throw new Error("Each field must be an object");
        if (!f.key || !f.label || !f.type) throw new Error("Each field needs key, label, type");
        if (!["text", "number", "select", "date", "textarea"].includes(f.type)) throw new Error(`Unknown field type: ${f.type}`);
      }
      setParseErr("");
      onChange(parsed);
    } catch (e: any) {
      const m = e?.message || "Invalid JSON";
      setParseErr(m);
      onError(`Booking fields JSON: ${m}`);
    }
  };

  const insertTemplate = () => {
    const tpl = [
      { key: "tire_size", label: "Tire size", type: "select", required: true, options: ["14\"", "15\"", "16\"", "17\"", "18\""] },
      { key: "brand", label: "Preferred brand", type: "text", placeholder: "e.g. Michelin" },
      { key: "quantity", label: "Quantity", type: "number" },
    ];
    setText(JSON.stringify(tpl, null, 2));
  };

  return (
    <div className="space-y-2">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={onBlur}
        rows={Math.min(14, Math.max(4, text.split("\n").length))}
        placeholder='[{"key":"tire_size","label":"Tire size","type":"select","options":["14\"","15\""]}]'
        className={`${inputCls} font-mono text-xs`}
      />
      <div className="flex items-center justify-between text-[11px]">
        <span className={parseErr ? "text-red-600" : "text-slate-500"}>{parseErr || "Edit JSON, save on blur. Supported types: text, number, select, date, textarea."}</span>
        <button type="button" onClick={insertTemplate} className="text-slate-700 font-semibold hover:underline">Insert template</button>
      </div>
    </div>
  );
}

/**
 * Inline image-upload widget for the admin edit modal.
 *
 * Renders a 96px thumbnail (with Cloudinary on-the-fly resize transform
 * when the URL is a Cloudinary asset), an upload button that opens the
 * native file picker, and a Clear button. Falls back gracefully when
 * Cloudinary env vars are missing -- the admin can still paste a URL.
 */
function ImageUploadField({ value, onChange, onError }: { value: string; onChange: (url: string) => void; onError: (msg: string) => void }) {
  const [busy, setBusy] = useState(false);
  const thumb = value ? cloudinaryTransform(value, "c_fill,g_auto,w_192,h_192,f_auto,q_auto") : "";

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { onError("Image is larger than 5 MB"); return; }
    setBusy(true);
    try {
      const r = await uploadToCloudinary(file);
      onChange(r.secure_url);
    } catch (err: any) {
      onError(err?.message || "Upload failed");
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-start gap-3">
        <div className="w-24 h-24 rounded-lg border border-slate-200 bg-slate-100 grid place-items-center overflow-hidden flex-shrink-0">
          {/* Plain <img> -- next/image needs a configured remotePatterns list which is overkill for the admin thumbnail. */}
          {thumb ? <img src={thumb} alt="" className="w-full h-full object-cover" /> : <span className="text-3xl">🖼️</span>}
        </div>
        <div className="flex-1 space-y-2">
          <label className={`inline-block px-4 py-2 rounded-full text-sm font-semibold cursor-pointer ${busy ? "bg-slate-300 text-slate-600" : "bg-slate-900 text-white"}`}>
            {busy ? "Uploading…" : value ? "Replace image" : "Upload image"}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={onFile} disabled={busy} />
          </label>
          {value ? (
            <button type="button" onClick={() => onChange("")} className="ml-2 text-sm font-semibold text-slate-500 hover:text-red-600">Clear</button>
          ) : null}
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="…or paste a CDN URL here"
            className={inputCls}
          />
          <p className="text-[11px] text-slate-500">JPG/PNG/WebP, max 5 MB. Cloudinary-served images get auto-resized on render.</p>
        </div>
      </div>
    </div>
  );
}

/**
 * A.2 — GalleryEditor.
 *
 * Stores a list of Cloudinary image URLs on services.gallery_images (JSONB
 * string[]). Reuses the same ImageUploadField widget for each slot — but
 * doesn't actually wire that here (would require a refactor); for now the
 * curator pastes URLs directly. Bounded to 12 entries (UI) / 24 (backend).
 */
function GalleryEditor({ value, onChange, onError }: { value: string[]; onChange: (v: string[]) => void; onError: (msg: string) => void }) {
  const items = Array.isArray(value) ? value : [];
  const add = () => {
    if (items.length >= 12) { onError("Maximum 12 gallery images per service."); return; }
    onChange([...items, ""]);
  };
  const set = (idx: number, url: string) => onChange(items.map((u, i) => (i === idx ? url : u)));
  const remove = (idx: number) => onChange(items.filter((_, i) => i !== idx));
  return (
    <div className="space-y-2">
      {items.length === 0 ? (
        <p className="text-[12px] text-slate-500 italic">No gallery images yet. Add Cloudinary URLs below.</p>
      ) : null}
      {items.map((u, i) => (
        <div key={i} className="flex items-center gap-2">
          {u ? (
            <img src={u} alt={`Gallery ${i + 1}`} className="h-12 w-12 rounded-lg object-cover ring-1 ring-slate-200" />
          ) : (
            <div className="h-12 w-12 rounded-lg bg-slate-100 ring-1 ring-slate-200" />
          )}
          <input
            type="text"
            value={u}
            onChange={(e) => set(i, e.target.value)}
            placeholder="https://res.cloudinary.com/…/image.jpg"
            className={inputCls}
          />
          <button type="button" onClick={() => remove(i)} className="px-3 rounded-full border border-slate-300 text-slate-500 hover:text-red-600">×</button>
        </div>
      ))}
      <button type="button" onClick={add} className="text-sm font-semibold text-slate-700">+ Add image</button>
    </div>
  );
}

/**
 * A.2 — FaqsEditor.
 *
 * CRUDs `/api/admin/service-faqs` for the given sub-service slug. Inline edit
 * with save/delete per row + an "Add FAQ" button. Auto-saves on Save click —
 * does NOT depend on the parent service modal's Save button. This way an
 * admin can manage FAQs without re-saving the whole sub-service row.
 */
function FaqsEditor({ slug, onError }: { slug: string; onError: (msg: string) => void }) {
  type Faq = { id: number; question: string; answer: string; display_order: number };
  const [items, setItems] = useState<Faq[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<{ question: string; answer: string }>({ question: "", answer: "" });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/service-faqs?slug=${encodeURIComponent(slug)}`, {
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "load_failed");
      setItems(Array.isArray(data.faqs) ? data.faqs : []);
    } catch (e) {
      onError(e instanceof Error ? e.message : "Could not load FAQs");
    }
    setLoading(false);
  }, [slug, onError]);
  useEffect(() => { load(); }, [load]);

  const create = async () => {
    if (!draft.question.trim() || !draft.answer.trim()) { onError("Both Q and A are required."); return; }
    setBusy(true);
    try {
      const res = await fetch("/api/admin/service-faqs", {
        method: "POST", headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ slug, question: draft.question, answer: draft.answer, display_order: items.length }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "create_failed");
      setDraft({ question: "", answer: "" });
      load();
    } catch (e) { onError(e instanceof Error ? e.message : "Could not save FAQ"); }
    setBusy(false);
  };

  const update = async (id: number, patch: Partial<Faq>) => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/service-faqs", {
        method: "PATCH", headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ id, ...patch }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({})))?.error || "update_failed");
      load();
    } catch (e) { onError(e instanceof Error ? e.message : "Could not update FAQ"); }
    setBusy(false);
  };

  const remove = async (id: number) => {
    if (!confirm("Delete this FAQ? This can't be undone.")) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/service-faqs", {
        method: "DELETE", headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({})))?.error || "delete_failed");
      load();
    } catch (e) { onError(e instanceof Error ? e.message : "Could not delete FAQ"); }
    setBusy(false);
  };

  if (loading) return <p className="text-[12px] text-slate-500 italic">Loading FAQs…</p>;
  return (
    <div className="space-y-3">
      {items.length === 0 ? (
        <p className="text-[12px] text-slate-500 italic">No FAQs yet. Add the first one below.</p>
      ) : null}
      {items.map((f) => (
        <div key={f.id} className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
          <input
            type="text"
            defaultValue={f.question}
            onBlur={(e) => { if (e.target.value !== f.question) update(f.id, { question: e.target.value }); }}
            placeholder="Question"
            className={inputCls + " font-semibold"}
          />
          <textarea
            defaultValue={f.answer}
            onBlur={(e) => { if (e.target.value !== f.answer) update(f.id, { answer: e.target.value }); }}
            placeholder="Answer"
            rows={3}
            className={inputCls}
          />
          <div className="flex justify-end">
            <button type="button" onClick={() => remove(f.id)} disabled={busy} className="text-xs font-semibold text-red-600 hover:underline">Delete</button>
          </div>
        </div>
      ))}
      <div className="rounded-lg bg-slate-50 ring-1 ring-slate-200 p-3 space-y-2">
        <input
          type="text"
          value={draft.question}
          onChange={(e) => setDraft((p) => ({ ...p, question: e.target.value }))}
          placeholder="New question"
          className={inputCls + " font-semibold"}
        />
        <textarea
          value={draft.answer}
          onChange={(e) => setDraft((p) => ({ ...p, answer: e.target.value }))}
          placeholder="Answer"
          rows={3}
          className={inputCls}
        />
        <button type="button" onClick={create} disabled={busy || !draft.question.trim() || !draft.answer.trim()} className="bg-slate-900 text-white px-4 py-1.5 rounded-full text-xs font-semibold disabled:opacity-50">
          {busy ? "Saving…" : "+ Add FAQ"}
        </button>
      </div>
    </div>
  );
}

/** Tiny helper — reads the admin auth token from sessionStorage (same as the rest of the admin app). */
function authHeaders(): Record<string, string> {
  const tok = typeof window !== "undefined" ? sessionStorage.getItem("admin_token") || localStorage.getItem("access_token") : null;
  return tok ? { Authorization: `Bearer ${tok}` } : {};
}


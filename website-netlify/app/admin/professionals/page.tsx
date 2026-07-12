"use client";
/**
 * Admin professional management + KYC verification center (Phase 1 + 2).
 * Wraps AdminShell so nav bar renders.
 */
import { useCallback, useEffect, useState } from "react";
import { Loader2, Search, ShieldCheck, X, Check, FileText, Wallet, User } from "lucide-react";
import AdminShell from "@/components/admin/AdminShell";
import { useAuth } from "@/lib/authContext";

type ProDoc = { id: number; doc_type: string; status: string; review_note: string; data_url: string; uploaded_at: string };
type Pro = {
  mechanic_id: number; user_id: number; name: string; email: string; phone: string;
  status: string; online: boolean; specialties: string[]; last_seen_at: string | null;
  category: string; city: string; state: string; onboarding_step: number;
  bank_name: string; account_number: string;
  available_kobo: number; lifetime_kobo: number;
  docs: ProDoc[]; doc_count: number; docs_approved: number; docs_pending: number;
};

const STATUSES = ["pending", "approved", "suspended", "rejected", "banned"] as const;
const DOC_LABELS: Record<string, string> = {
  nin: "NIN",
  drivers_license: "Driver's License",
  proof_of_address: "Proof of Address",
  passport_photo: "Passport Photo",
  professional_id: "Professional ID",
  vehicle_registration: "Vehicle Registration",
  insurance: "Insurance Certificate",
  vehicle_photo: "Vehicle Photo",
};

export default function AdminProfessionalsPage() {
  return <AdminShell><Inner /></AdminShell>;
}

function Inner() {
  const { fetchAuthed, isAuthenticated } = useAuth();
  const [rows, setRows] = useState<Pro[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [status, setStatus] = useState<string>("pending");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      if (q.trim()) params.set("q", q.trim());
      const res = await fetchAuthed(`/api/admin/professionals?${params.toString()}`);
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setRows(data.professionals || []);
      const c: Record<string, number> = {};
      (data.counts || []).forEach((r: { status: string; count: number }) => { c[r.status] = r.count; });
      setCounts(c);
    } catch (e: any) { setError(e?.message || "Failed to load"); }
    finally { setLoading(false); }
  }, [fetchAuthed, status, q]);

  useEffect(() => { if (isAuthenticated) load(); }, [isAuthenticated, load]);

  async function act(pro: Pro, action: "approve" | "reject" | "suspend" | "activate" | "ban", note?: string) {
    setActing(`m${pro.mechanic_id}`);
    try {
      const res = await fetchAuthed(`/api/admin/professionals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mechanic_id: pro.mechanic_id, action, note: note || "" }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      await load();
    } catch (e: any) { setError(e?.message || "Failed"); }
    finally { setActing(null); }
  }

  async function actDoc(docId: number, docAction: "approve" | "reject" | "resubmit", note?: string) {
    setActing(`d${docId}`);
    try {
      const res = await fetchAuthed(`/api/admin/professionals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ document_id: docId, doc_action: docAction, note: note || "" }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      await load();
    } catch (e: any) { setError(e?.message || "Failed"); }
    finally { setActing(null); }
  }

  return (
    <>
      <div>
        <h1 className="h2 mt-2 text-navy">Professionals & verification.</h1>
        <p className="mt-2 text-sm text-ink-500">Review KYC documents and approve, reject or suspend pro accounts. Pros cannot go online until approved.</p>
      </div>

      {/* Tabs + search */}
      <div className="mt-8 flex flex-wrap gap-3 items-center">
        {STATUSES.map((st) => (
          <button key={st} onClick={() => setStatus(st)} className={`px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-[0.12em] transition ${status === st ? "bg-navy text-white" : "bg-white text-navy border border-ink-200 hover:bg-ink-50"}`}>
            {st} {typeof counts[st] === "number" ? <span className="ml-1 opacity-70">{counts[st]}</span> : null}
          </button>
        ))}
        <div className="relative ml-auto">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") load(); }} placeholder="Search email or name…" className="pl-9 pr-3 py-2 rounded-full border border-ink-200 bg-white text-sm w-64 focus:outline-none focus:ring-2 focus:ring-navy/20" />
        </div>
      </div>

      {error && <div className="mt-4 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</div>}

      <div className="mt-6 space-y-3">
        {loading ? (
          <div className="card p-6"><Loader2 size={18} className="animate-spin" /></div>
        ) : rows.length === 0 ? (
          <div className="card p-8 text-center"><ShieldCheck size={32} className="text-ink-400 inline-block" /><p className="mt-3 text-sm text-ink-500">No {status} pros.</p></div>
        ) : rows.map((p) => {
          const isOpen = expanded === p.mechanic_id;
          return (
            <div key={p.mechanic_id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-[11px] font-bold text-ink-500">PRO-{p.mechanic_id}</span>
                    <StatusPill status={p.status} />
                    {p.online && <span className="text-[10px] font-bold uppercase tracking-[0.1em] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">ONLINE</span>}
                    <span className="text-[10px] font-bold uppercase tracking-[0.1em] bg-navy/10 text-navy px-2 py-0.5 rounded">{p.category || "uncategorized"}</span>
                  </div>
                  <div className="mt-2 font-display text-lg font-black text-navy flex items-center gap-2"><User size={16} />{p.name || "(no name)"}</div>
                  <div className="mt-1 text-sm text-ink-700">{p.email}{p.phone ? ` · ${p.phone}` : ""}{p.city ? ` · ${p.city}, ${p.state}` : ""}</div>
                  <div className="mt-2 flex flex-wrap gap-3 text-xs text-ink-500">
                    <span className="inline-flex items-center gap-1"><FileText size={12}/> Docs: {p.docs_approved}/{p.doc_count} approved</span>
                    <span className="inline-flex items-center gap-1"><Wallet size={12}/> Wallet: ₦{((p.available_kobo || 0)/100).toLocaleString()}</span>
                    <span>Onboarding step: {p.onboarding_step}/6</span>
                  </div>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button onClick={() => setExpanded(isOpen ? null : p.mechanic_id)} className="inline-flex items-center gap-1.5 rounded-full border border-ink-200 bg-white text-navy px-3 py-1.5 text-xs font-bold hover:bg-ink-50">{isOpen ? "Hide" : "Review"} docs</button>
                  {p.status === "pending" && (
                    <>
                      <button disabled={acting === `m${p.mechanic_id}`} onClick={() => { const n = window.prompt("Reject reason (shared with pro):", ""); if (n === null) return; act(p, "reject", n); }} className="inline-flex items-center gap-1.5 rounded-full border border-ink-200 bg-white text-navy px-3 py-1.5 text-xs font-bold hover:bg-ink-50 disabled:opacity-60"><X size={12}/> Reject</button>
                      <button disabled={acting === `m${p.mechanic_id}`} onClick={() => act(p, "approve")} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold disabled:opacity-60"><Check size={12}/> Approve</button>
                    </>
                  )}
                  {p.status === "approved" && (
                    <>
                      <button disabled={acting === `m${p.mechanic_id}`} onClick={() => { const n = window.prompt("Suspension reason:", ""); if (n === null) return; act(p, "suspend", n); }} className="inline-flex items-center gap-1.5 rounded-full bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 text-xs font-bold disabled:opacity-60">Suspend</button>
                      <button disabled={acting === `m${p.mechanic_id}`} onClick={() => { const n = window.prompt("Ban reason (permanent — shared with pro):", ""); if (n === null) return; act(p, "ban", n); }} className="inline-flex items-center gap-1.5 rounded-full bg-red-700 hover:bg-red-800 text-white px-3 py-1.5 text-xs font-bold disabled:opacity-60">Ban</button>
                    </>
                  )}
                  {p.status === "suspended" && (
                    <>
                      <button disabled={acting === `m${p.mechanic_id}`} onClick={() => act(p, "activate")} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold disabled:opacity-60">Reactivate</button>
                      <button disabled={acting === `m${p.mechanic_id}`} onClick={() => { const n = window.prompt("Ban reason (permanent — shared with pro):", ""); if (n === null) return; act(p, "ban", n); }} className="inline-flex items-center gap-1.5 rounded-full bg-red-700 hover:bg-red-800 text-white px-3 py-1.5 text-xs font-bold disabled:opacity-60">Ban</button>
                    </>
                  )}
                  {p.status === "rejected" && (
                    <button disabled={acting === `m${p.mechanic_id}`} onClick={() => act(p, "approve")} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold disabled:opacity-60"><Check size={12}/> Approve</button>
                  )}
                  {p.status === "banned" && (
                    <button disabled={acting === `m${p.mechanic_id}`} onClick={() => { if (!window.confirm("Lift the ban and reactivate this pro?")) return; act(p, "activate"); }} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold disabled:opacity-60">Lift ban</button>
                  )}
                </div>
              </div>

              {/* Docs review panel */}
              {isOpen && (
                <div className="mt-5 border-t border-ink-100 pt-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {p.docs.length === 0 ? (
                      <p className="text-sm text-ink-500 col-span-2">No documents uploaded yet.</p>
                    ) : p.docs.map((d) => (
                      <div key={d.id} className="rounded-xl border border-ink-200 bg-ink-50 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-bold text-navy">{DOC_LABELS[d.doc_type] || d.doc_type}</div>
                            <div className="text-[10px] uppercase tracking-[0.1em] text-ink-500 mt-1">{d.status}</div>
                          </div>
                          <StatusPill status={d.status} />
                        </div>
                        {d.data_url && d.data_url.startsWith("data:image") ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={d.data_url} alt={d.doc_type} className="mt-2 w-full h-40 object-cover rounded-lg" />
                        ) : d.data_url ? (
                          <a href={d.data_url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs text-navy underline">Open document</a>
                        ) : null}
                        {d.review_note ? <p className="mt-2 text-[11px] text-ink-500 italic">Note: {d.review_note}</p> : null}
                        {d.status === "pending" && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button disabled={acting === `d${d.id}`} onClick={() => { const n = window.prompt("Rejection reason:", "") || ""; if (!n) return; actDoc(d.id, "reject", n); }} className="flex-1 rounded-full border border-ink-200 bg-white text-navy px-2 py-1.5 text-[11px] font-bold hover:bg-ink-50">Reject</button>
                            <button disabled={acting === `d${d.id}`} onClick={() => { const n = window.prompt("What should the pro fix before re-uploading?", "Document is unclear — please re-upload."); if (n === null) return; actDoc(d.id, "resubmit", n); }} className="flex-1 rounded-full border border-amber-300 bg-amber-50 text-amber-800 px-2 py-1.5 text-[11px] font-bold hover:bg-amber-100">Resubmit</button>
                            <button disabled={acting === `d${d.id}`} onClick={() => actDoc(d.id, "approve")} className="flex-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white px-2 py-1.5 text-[11px] font-bold">Approve</button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

function StatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: "bg-amber-100 text-amber-800",
    approved: "bg-emerald-100 text-emerald-800",
    rejected: "bg-rose-100 text-rose-800",
    suspended: "bg-red-100 text-red-800",
    banned: "bg-red-700 text-white",
  };
  return <span className={`text-[10px] font-bold uppercase tracking-[0.1em] px-2 py-0.5 rounded ${styles[status] || "bg-ink-100 text-ink-700"}`}>{status}</span>;
}

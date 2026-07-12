"use client";
/** Admin site settings — whitelisted key/value store in Postgres. */
import { useCallback, useEffect, useState } from "react";
import { Loader2, AlertCircle, CheckCircle2, Save } from "lucide-react";
import AdminShell from "@/components/admin/AdminShell";
import { useAuth } from "@/lib/authContext";

type Settings = Record<string, string>;

const TEXT_FIELDS: { key: string; label: string; placeholder?: string; hint?: string }[] = [
  { key: "site_name", label: "Site name" },
  { key: "support_email", label: "Support email", placeholder: "hello@maxtonautoz.com" },
  { key: "support_phone", label: "Support phone", placeholder: "+234 …" },
  { key: "support_whatsapp", label: "WhatsApp number", placeholder: "+234 …" },
  { key: "office_address", label: "Office address" },
  { key: "platform_fee_percent", label: "Platform fee (%)", hint: "Commission taken from each completed job." },
];

const TOGGLE_FIELDS: { key: string; label: string; hint: string }[] = [
  { key: "bookings_enabled", label: "Bookings enabled", hint: "Turn off to stop accepting new bookings." },
  { key: "payouts_enabled", label: "Payouts enabled", hint: "Turn off to pause pro cashout requests." },
  { key: "maintenance_mode", label: "Maintenance mode", hint: "Shows the maintenance message to visitors." },
];

const DISPATCH_FIELDS: { key: string; label: string; hint?: string }[] = [
  { key: "dispatch_window_seconds", label: "Broadcast window (seconds)", hint: "How long each dispatch round lasts before rebroadcast." },
  { key: "dispatch_base_radius_km", label: "Base search radius (km)", hint: "Round-1 radius around the customer." },
  { key: "dispatch_radius_increment_km", label: "Radius increment (km)", hint: "Added each rebroadcast round." },
  { key: "dispatch_max_radius_km", label: "Max search radius (km)" },
  { key: "weight_distance", label: "Priority weight: distance" },
  { key: "weight_rating", label: "Priority weight: rating" },
  { key: "weight_acceptance", label: "Priority weight: acceptance rate" },
  { key: "weight_completion", label: "Priority weight: completion rate" },
  { key: "weight_activity", label: "Priority weight: recent activity" },
  { key: "coming_soon_services", label: "Coming-soon service slugs", hint: "Comma-separated slugs blocked from booking (shown as COMING SOON)." },
];

export default function AdminSettingsPage() { return <AdminShell><Inner /></AdminShell>; }

function Inner() {
  const { fetchAuthed, isAuthenticated } = useAuth();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetchAuthed("/api/admin/settings");
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setSettings(data.settings || {});
    } catch (e: any) { setError(e?.message || "Failed to load"); }
  }, [fetchAuthed]);

  useEffect(() => { if (isAuthenticated) load(); }, [isAuthenticated, load]);

  function set(key: string, value: string) {
    setSaved(false);
    setSettings((s) => ({ ...(s || {}), [key]: value }));
  }

  async function save() {
    if (!settings) return;
    setSaving(true); setError(null); setSaved(false);
    try {
      const res = await fetchAuthed("/api/admin/settings", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setSettings(data.settings || settings);
      setSaved(true);
    } catch (e: any) { setError(e?.message || "Failed to save"); }
    finally { setSaving(false); }
  }

  if (error && !settings) return (
    <div className="mt-4 flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
      <AlertCircle size={16} className="shrink-0 mt-0.5" /><span>{error}</span>
    </div>
  );
  if (!settings) return <p className="text-sm text-ink-500 flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Loading settings…</p>;

  return (
    <>
      <div>
        <h1 className="h2 mt-2 text-navy">Site settings.</h1>
        <p className="mt-2 text-sm text-ink-500">Platform-wide configuration. Changes take effect immediately after saving.</p>
      </div>

      {error && (
        <div className="mt-4 flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
          <AlertCircle size={16} className="shrink-0 mt-0.5" /><span>{error}</span>
        </div>
      )}

      <div className="mt-8 card p-6">
        <h3 className="text-sm font-extrabold text-navy uppercase tracking-[0.1em]">Business details</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {TEXT_FIELDS.map((f) => (
            <label key={f.key} className="block">
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-500">{f.label}</span>
              <input value={settings[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} placeholder={f.placeholder}
                className="mt-1 w-full rounded-xl bg-white border border-ink-200 px-3 py-2.5 text-sm font-medium text-navy outline-none focus:border-navy" />
              {f.hint && <span className="mt-1 block text-[11px] text-ink-500">{f.hint}</span>}
            </label>
          ))}
        </div>
      </div>

      <div className="mt-6 card p-6">
        <h3 className="text-sm font-extrabold text-navy uppercase tracking-[0.1em]">Platform switches</h3>
        <div className="mt-4 space-y-4">
          {TOGGLE_FIELDS.map((f) => {
            const on = settings[f.key] === "true";
            return (
              <div key={f.key} className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-bold text-navy">{f.label}</div>
                  <div className="text-[11px] text-ink-500">{f.hint}</div>
                </div>
                <button onClick={() => set(f.key, on ? "false" : "true")} aria-pressed={on}
                  className={`relative h-6 w-11 rounded-full transition ${on ? "bg-emerald-500" : "bg-ink-200"}`}>
                  <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-[left] ${on ? "left-[22px]" : "left-0.5"}`} />
                </button>
              </div>
            );
          })}
          <label className="block">
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-500">Maintenance message</span>
            <textarea value={settings.maintenance_message ?? ""} onChange={(e) => set("maintenance_message", e.target.value)} rows={2}
              placeholder="We're doing scheduled maintenance — back shortly."
              className="mt-1 w-full rounded-xl bg-white border border-ink-200 px-3 py-2.5 text-sm font-medium text-navy outline-none focus:border-navy" />
          </label>
        </div>
      </div>

      <div className="mt-6 card p-6">
        <h3 className="text-sm font-extrabold text-navy uppercase tracking-[0.1em]">Dispatch engine</h3>
        <p className="mt-1 text-xs text-ink-500">Controls the Uber-style job broadcast: window length, radius expansion per round, and how professionals are priority-scored.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {DISPATCH_FIELDS.map((f) => (
            <label key={f.key} className="block">
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-500">{f.label}</span>
              <input value={settings[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)}
                className="mt-1 w-full rounded-xl bg-white border border-ink-200 px-3 py-2.5 text-sm font-medium text-navy outline-none focus:border-navy" />
              {f.hint && <span className="mt-1 block text-[11px] text-ink-500">{f.hint}</span>}
            </label>
          ))}
        </div>
      </div>

      <div className="mt-6 flex items-center gap-3">
        <button onClick={save} disabled={saving} className="btn-primary inline-flex items-center gap-2 disabled:opacity-50">
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save settings
        </button>
        {saved && <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700"><CheckCircle2 size={14} /> Saved</span>}
      </div>
    </>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, ArrowUpRight, BadgeCheck, Check, Globe, MapPin, Plus, Search } from "lucide-react";
import { Spinner } from "@/components/client-ui";

export type RoleResult = { title: string; company: string; location: string | null; url: string; posted: string | null; site: string | null; check: "verified" | "check" };
export type RoleSearchRow = { id: string; role: string; location: string | null; results: RoleResult[]; created_at: string };

const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };

/**
 * Role search (on click): pick a role - your target, one from your Career map, or any - and Jobcraft searches
 * the web for open jobs in India right now. Results stay here; each is checked on its own page where possible.
 */
export function RoleSearch({ roles, city, recent: initial }: { roles: string[]; city: string | null; recent: RoleSearchRow[] }) {
  const [recent, setRecent] = useState(initial);
  const [role, setRole] = useState(initial[0]?.role ?? roles[0] ?? "");
  const [place, setPlace] = useState(city ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [left, setLeft] = useState<number | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState<Record<string, string>>({});

  const current = recent.find((r) => r.role.toLowerCase() === role.trim().toLowerCase());

  async function search() {
    if (role.trim().length < 3) return setError("Pick or type a role.");
    setBusy(true);
    setError("");
    const r = await fetch("/api/research/roles", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: role.trim(), location: place.trim() }) }).then((x) => x.json()).catch(() => ({ error: "Couldn't reach Jobcraft." }));
    setBusy(false);
    if (r.error) return setError(r.error);
    setRecent((l) => [r.search, ...l.filter((x) => x.role.toLowerCase() !== r.search.role.toLowerCase())]);
    setLeft(r.left);
  }

  async function save(j: RoleResult) {
    setSaving(j.url);
    const r = await fetch("/api/research/roles/save", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(j) }).then((x) => x.json()).catch(() => ({ error: "Couldn't reach Jobcraft." }));
    setSaving(null);
    if (r.appId) setSaved((s) => ({ ...s, [j.url]: r.appId }));
    else setFailed((f) => ({ ...f, [j.url]: r.error ?? "Couldn't save it." }));
  }

  return (
    <section className="card fade-up p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-[1.25rem] font-bold leading-tight"><Globe size={18} className="text-brand" /> Search the web for a role</h2>
          <p className="mt-0.5 text-[0.86rem] text-muted">Open jobs across job sites and company pages, found when you click. Uses AI credit.</p>
        </div>
        {left != null && <span className="text-[0.8rem] text-muted">{left} search{left === 1 ? "" : "es"} left today</span>}
      </div>

      {roles.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {roles.map((r) => (
            <button key={r} onClick={() => setRole(r)} className={`rounded-full px-3 py-1.5 text-[0.82rem] font-semibold transition ${role === r ? "bg-side text-cream" : "bg-line-2 text-ink hover:bg-brand-soft"}`}>{r}</button>
          ))}
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2.5">
        <input value={role} onChange={(e) => setRole(e.target.value)} placeholder="Role, e.g. Regional Operations Head" className="field min-w-0 flex-[2]" style={{ minWidth: 220 }} />
        <label className="relative min-w-0 flex-1" style={{ minWidth: 150 }}>
          <MapPin size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input value={place} onChange={(e) => setPlace(e.target.value)} placeholder="City (optional)" className="field w-full pl-9" />
        </label>
        <button onClick={search} disabled={busy} className="btn btn-clay h-11 px-5">{busy ? <Spinner /> : <Search size={16} />} {busy ? "Searching the web..." : "Search"}</button>
      </div>
      {busy && <p className="mt-2 text-[0.82rem] text-muted">Searching job sites and company pages, then checking each link. Takes about a minute.</p>}
      {error && <p className="mt-2 flex items-center gap-1.5 text-[0.86rem] text-bad"><AlertCircle size={14} /> {error}</p>}

      {current && (
        <div className="mt-5">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 text-[0.82rem] text-muted">
            <span><b className="text-ink">{current.results.length}</b> open job{current.results.length === 1 ? "" : "s"} for {current.role}{current.location ? ` near ${current.location}` : ""}</span>
            <span suppressHydrationWarning>searched {new Date(current.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
          </div>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
            {current.results.map((j) => (
              <li key={j.url} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display text-[1rem] font-bold text-ink" title={j.title}>{j.title}</span>
                  <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-[0.82rem] text-muted">
                    <b className="text-ink">{j.company}</b>
                    {j.location && <span>· {j.location}</span>}
                    {j.posted && <span>· {j.posted}</span>}
                    <span>· {j.site || host(j.url)}</span>
                  </span>
                  {failed[j.url] && <span className="mt-0.5 block text-[0.78rem] text-clay-ink">{failed[j.url]}</span>}
                </span>
                {j.check === "verified"
                  ? <span className="chip shrink-0 bg-good-soft text-good" data-tip="Jobcraft opened the job page and found this job"><BadgeCheck size={13} /> Checked</span>
                  : <span className="chip shrink-0 bg-line-2 text-muted" data-tip="This site doesn't let servers read it - open it to check it's still open">Open to check</span>}
                <span className="flex shrink-0 items-center gap-2">
                  {saved[j.url] ? (
                    <Link href={`/jobs/${saved[j.url]}`} className="btn btn-ghost btn-sm text-good"><Check size={14} /> Saved · Open <ArrowRight size={13} /></Link>
                  ) : (
                    <button disabled={saving === j.url} onClick={() => save(j)} className="btn btn-clay btn-sm">{saving === j.url ? <Spinner /> : <Plus size={14} />} Save</button>
                  )}
                  <a href={j.url} target="_blank" rel="noreferrer" className="btn btn-ghost h-9 w-9 px-0" aria-label="Open the job" data-tip="Open the job"><ArrowUpRight size={14} /></a>
                </span>
              </li>
            ))}
            {!current.results.length && <li className="px-4 py-6 text-center text-[0.88rem] text-muted">No open jobs found this time. Try a broader title or another city.</li>}
          </ul>
        </div>
      )}
    </section>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, ArrowUpRight, BadgeCheck, Check, Clock, Globe, MapPin, Plus, Search } from "lucide-react";
import { Spinner, Working } from "@/components/client-ui";
import { CompanyWordmark } from "@/components/CompanyWordmark";
import { SourceIcon } from "@/components/SourceIcon";
import { jobSource } from "@/lib/job-source";

export type RoleResult = { title: string; company: string; location: string | null; url: string; posted: string | null; site: string | null; check: "verified" | "check" };
export type RoleSearchRow = { id: string; role: string; location: string | null; results: RoleResult[]; created_at: string };

// column widths shared by the result rows and their pinned header
const COLS = {
  company: "hidden w-[130px] shrink-0 sm:block",
  source: "hidden w-[120px] shrink-0 items-center gap-2 xl:flex",
  status: "flex w-[118px] shrink-0 justify-center",
  actions: "flex w-[140px] shrink-0 items-center justify-end gap-2",
};
const when = (d: string) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/**
 * Search the web (on click): pick a role - your target, one from your Career map, or any - and Jobcraft searches
 * the web for open jobs in India right now. Results stay here; each is checked on its own page where possible.
 */
export function RoleSearch({ roles, city, recent: initial }: { roles: string[]; city: string | null; recent: RoleSearchRow[] }) {
  const [recent, setRecent] = useState(initial);
  const [role, setRole] = useState(initial[0]?.role ?? roles[0] ?? "");
  const [place, setPlace] = useState(city ?? "");
  const [shown, setShown] = useState<string | null>(initial[0]?.id ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [left, setLeft] = useState<number | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState<Record<string, string>>({});

  const current = recent.find((r) => r.id === shown) ?? null;

  async function search(e?: React.FormEvent) {
    e?.preventDefault();
    if (role.trim().length < 3) return setError("Pick or type a role.");
    setBusy(true);
    setError("");
    const r = await fetch("/api/research/roles", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: role.trim(), location: place.trim() }) }).then((x) => x.json()).catch(() => ({ error: "Couldn't reach Jobcraft." }));
    setBusy(false);
    if (r.error) return setError(r.error);
    setRecent((l) => [r.search, ...l.filter((x) => x.role.toLowerCase() !== r.search.role.toLowerCase())]);
    setShown(r.search.id);
    setLeft(r.left);
  }

  async function save(j: RoleResult) {
    setSaving(j.url);
    const r = await fetch("/api/research/roles/save", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(j) }).then((x) => x.json()).catch(() => ({ error: "Couldn't reach Jobcraft." }));
    setSaving(null);
    if (r.appId) setSaved((s) => ({ ...s, [j.url]: r.appId }));
    else setFailed((f) => ({ ...f, [j.url]: r.error ?? "Couldn't save it." }));
  }

  const railTitle = "mb-2 text-[0.72rem] font-bold uppercase tracking-[0.12em] text-muted";

  return (
    <div className="grid items-start gap-5 fade-up lg:grid-cols-[300px_minmax(0,1fr)]">
      {/* Search rail */}
      <aside className="card space-y-5 p-4 lg:sticky lg:top-4">
        <form onSubmit={search} className="space-y-2.5">
          <div className={railTitle}>Search the web for</div>
          <label className="flex items-center gap-2 rounded-2xl border border-line bg-bg px-3.5">
            <Search size={15} className="shrink-0 text-muted" />
            <input value={role} onChange={(e) => setRole(e.target.value)} placeholder="Role, e.g. Regional Operations Head" aria-label="Role" className="h-11 min-w-0 flex-1 bg-transparent text-[0.92rem] outline-none" />
          </label>
          <label className="flex items-center gap-2 rounded-2xl border border-line bg-bg px-3.5">
            <MapPin size={15} className="shrink-0 text-muted" />
            <input value={place} onChange={(e) => setPlace(e.target.value)} placeholder="City (optional)" aria-label="City" className="h-11 min-w-0 flex-1 bg-transparent text-[0.92rem] outline-none" />
          </label>
          <button disabled={busy} className="btn btn-clay h-11 w-full">{busy ? <Spinner /> : <Globe size={16} />} {busy ? "Searching the web..." : "Search the web"}</button>
          <p className="text-[0.76rem] text-muted">Job sites and company pages, checked when you click. Uses AI credit{left != null ? ` · ${left} search${left === 1 ? "" : "es"} left today` : ""}.</p>
          {error && <p className="flex items-center gap-1.5 text-[0.84rem] text-bad"><AlertCircle size={14} /> {error}</p>}
        </form>

        {roles.length > 0 && (
          <div>
            <div className={railTitle}>Your roles</div>
            <div className="space-y-0.5">
              {roles.map((r) => (
                <button key={r} onClick={() => setRole(r)} className={`block w-full truncate rounded-xl px-3 py-1.5 text-left text-[0.86rem] font-semibold transition ${role === r ? "bg-brand-soft text-brand" : "text-ink hover:bg-line-2"}`} title={r}>{r}</button>
              ))}
            </div>
          </div>
        )}

        {recent.length > 0 && (
          <div className="border-t border-line pt-4">
            <div className={railTitle}>Recent searches</div>
            <div className="space-y-0.5">
              {recent.map((s) => (
                <button key={s.id} onClick={() => { setShown(s.id); setRole(s.role); if (s.location) setPlace(s.location); }} className={`flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left transition ${shown === s.id ? "bg-brand-soft" : "hover:bg-line-2"}`}>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[0.86rem] font-semibold ${shown === s.id ? "text-brand" : "text-ink"}`}>{s.role}</span>
                    <span className="flex items-center gap-1 text-[0.74rem] text-muted" suppressHydrationWarning><Clock size={11} /> {when(s.created_at)}{s.location ? ` · ${s.location}` : ""}</span>
                  </span>
                  <span className="shrink-0 rounded-full bg-line-2 px-2 text-[0.74rem] font-semibold tabular-nums text-muted">{s.results.length}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>

      {/* Results */}
      <section className="min-w-0">
        {busy ? (
          <Working title={`Searching the web for ${role.trim()}`} sub="About a minute. Keep this tab open." steps={["Searching job sites...", "Searching company careers pages...", "Opening each job to check it's still open..."]} />
        ) : current ? (
          <>
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[1.2rem] font-bold leading-none">
                {current.results.length} open job{current.results.length === 1 ? "" : "s"} <span className="text-muted">· {current.role}{current.location ? ` near ${current.location}` : ""}</span>
              </h2>
              <span className="text-[0.8rem] text-muted" suppressHydrationWarning>searched {when(current.created_at)}</span>
            </div>
            {current.results.length > 0 && (
              <div className="sticky top-[68px] z-10 hidden items-center gap-x-4 rounded-t-[22px] border border-line bg-brand-soft px-5 py-3 text-[0.76rem] font-bold uppercase tracking-[0.12em] text-brand-ink shadow-[0_8px_16px_-14px_rgba(0,30,70,.35)] sm:flex lg:top-0">
                <span className={COLS.company}>Company</span>
                <span className="min-w-0 flex-1">Role</span>
                <span className={COLS.source}>Source</span>
                <span className={COLS.status}>Status</span>
                <span className={COLS.actions} />
              </div>
            )}
            <ul className={`card divide-y divide-line overflow-hidden ${current.results.length ? "sm:rounded-t-none sm:border-t-0" : ""}`}>
              {current.results.map((j) => {
                const src = jobSource(j.url);
                return (
                  <li key={j.url} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                    <span className={COLS.company}><CompanyWordmark name={j.company} jobUrl={null} height={22} iconSize={28} nameClass="truncate text-[0.9rem] font-bold text-ink" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 font-display text-[1rem] font-bold leading-snug text-ink" title={j.title}>{j.title}</span>
                      <span className="flex min-w-0 items-center gap-1.5 text-[0.82rem] text-muted">
                        <span className="truncate font-semibold text-ink sm:hidden">{j.company}</span>
                        {j.location && <span className="flex min-w-0 items-center gap-1 truncate"><MapPin size={12} className="shrink-0" />{j.location}</span>}
                        {j.posted && <span className="shrink-0">· {j.posted}</span>}
                      </span>
                      {failed[j.url] && <span className="mt-0.5 block text-[0.78rem] text-clay-ink">{failed[j.url]}</span>}
                    </span>
                    <span className={COLS.source} title={src.host || undefined}>
                      <SourceIcon src={src} size={20} />
                      <span className="truncate text-[0.84rem] font-semibold text-ink">{src.name === "Careers page" && j.site ? j.site : src.name}</span>
                    </span>
                    <span className={COLS.status}>
                      {j.check === "verified"
                        ? <span className="chip bg-good-soft text-good" data-tip="Jobcraft opened the job page and found this job"><BadgeCheck size={13} /> Checked</span>
                        : <span className="chip bg-line-2 text-muted" data-tip="This site doesn't let servers read it - open it to check it's still open">Open to check</span>}
                    </span>
                    <span className={COLS.actions}>
                      {saved[j.url] ? (
                        <Link href={`/jobs/${saved[j.url]}`} className="btn btn-ghost btn-sm text-good"><Check size={14} /> Open <ArrowRight size={13} /></Link>
                      ) : (
                        <button disabled={saving === j.url} onClick={() => save(j)} className="btn btn-clay btn-sm">{saving === j.url ? <Spinner /> : <Plus size={14} />} Save</button>
                      )}
                      <a href={j.url} target="_blank" rel="noreferrer" className="btn btn-ghost h-9 w-9 px-0" aria-label="Open the job" data-tip="Open the job"><ArrowUpRight size={14} /></a>
                    </span>
                  </li>
                );
              })}
              {!current.results.length && <li className="px-5 py-10 text-center text-[0.9rem] text-muted">No open jobs found this time. Try a broader title or another city.</li>}
            </ul>
          </>
        ) : (
          <div className="card grid place-items-center px-6 py-14 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-soft text-brand"><Globe size={22} /></span>
            <h2 className="mt-3 text-[1.2rem] font-bold">Find open jobs anywhere on the web</h2>
            <p className="mt-1 max-w-md text-[0.9rem] text-muted">Pick a role on the left and press Search. Jobcraft looks across job sites and company careers pages, then opens each job to check it&apos;s still open.</p>
          </div>
        )}
      </section>
    </div>
  );
}

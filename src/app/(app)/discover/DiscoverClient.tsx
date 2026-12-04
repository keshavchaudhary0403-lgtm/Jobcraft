"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, ExternalLink, MapPin, Plus, Search, X } from "lucide-react";
import { CompanyWordmark } from "@/components/CompanyWordmark";
import { Spinner } from "@/components/client-ui";
import { nearby } from "@/lib/discover";

export type Followed = { id: string; name: string; ats: "greenhouse" | "lever" | "ashby"; slug: string; refreshed_at: string | null };
export type Found = { id: string; watch_id: string; company: string; role: string; location: string | null; url: string; posted_at: string | null; first_seen: string; score: number; status: "new" | "dismissed" | "saved" };

const ago = (d: string | null) => {
  if (!d) return "";
  const n = Math.floor((Date.now() - Date.parse(d)) / 864e5);
  return n <= 0 ? "today" : n === 1 ? "yesterday" : n < 30 ? `${n}d ago` : `${Math.floor(n / 30)}mo ago`;
};
const match = (s: number) => (s >= 60 ? { label: "Strong match", cls: "bg-good-soft text-good" } : s >= 35 ? { label: "Possible", cls: "bg-ocean-soft text-ocean" } : { label: "Low match", cls: "bg-line-2 text-muted" });
const PAGE = 40;

/**
 * Discover: follow companies (their public Greenhouse / Lever / Ashby boards) and see their open jobs,
 * ranked against your target role and city - free, no AI credit. Save the good ones to Jobcraft in one click.
 */
export function DiscoverClient({ followed: initialFollowed, jobs: initialJobs, city, target, needsMigration }: { followed: Followed[]; jobs: Found[]; city: string | null; target: string | null; needsMigration: boolean }) {
  const router = useRouter();
  const [followed, setFollowed] = useState(initialFollowed);
  const [jobs, setJobs] = useState(initialJobs);
  const [input, setInput] = useState("");
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [q, setQ] = useState("");
  const [near, setNear] = useState(true);
  const [sort, setSort] = useState<"match" | "new">("match");
  const [only, setOnly] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [busy, setBusy] = useState<string | null>(null);
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [refreshing, setRefreshing] = useState(initialFollowed.length > 0);

  // New data from the server (after following a company or a refresh) replaces the local copy.
  const [prev, setPrev] = useState({ initialJobs, initialFollowed });
  if (prev.initialJobs !== initialJobs || prev.initialFollowed !== initialFollowed) {
    setPrev({ initialJobs, initialFollowed });
    setJobs(initialJobs);
    setFollowed(initialFollowed);
  }

  // Re-read boards not read in the last 6 hours.
  useEffect(() => {
    if (!initialFollowed.length) return;
    fetch("/api/discover/refresh", { method: "POST" })
      .then((r) => r.json())
      .then((r: { refreshed?: number }) => { if (r.refreshed) router.refresh(); })
      .catch(() => {})
      .finally(() => setRefreshing(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function follow(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim()) return;
    setAdding(true);
    setMsg(null);
    const r = await fetch("/api/discover/companies", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ input }) }).then((x) => x.json()).catch(() => ({ error: "Couldn't reach Jobcraft." }));
    setAdding(false);
    if (r.error) return setMsg({ tone: "bad", text: r.error });
    setInput("");
    setMsg({ tone: "good", text: `Following ${r.watch.name} - ${r.jobs} open job${r.jobs === 1 ? "" : "s"}.` });
    router.refresh();
  }

  async function unfollow(f: Followed) {
    setFollowed((l) => l.filter((x) => x.id !== f.id));
    setJobs((l) => l.filter((j) => j.watch_id !== f.id));
    if (only === f.id) setOnly(null);
    await fetch("/api/discover/companies", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: f.id }) }).catch(() => {});
  }

  async function act(j: Found, action: "save" | "dismiss" | "restore") {
    setBusy(j.id);
    const r = await fetch("/api/discover/jobs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: j.id, action }) }).then((x) => x.json()).catch(() => ({ error: "Couldn't reach Jobcraft." }));
    setBusy(null);
    if (r.error) return setMsg({ tone: "bad", text: r.error });
    if (action === "save") setSaved((s) => ({ ...s, [j.id]: r.appId }));
    else setJobs((l) => l.map((x) => (x.id === j.id ? { ...x, status: action === "dismiss" ? "dismissed" : "new" } : x)));
  }

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const j of jobs) if (j.status === "new" && (!near || nearby(j.location ?? "", city))) m.set(j.watch_id, (m.get(j.watch_id) ?? 0) + 1);
    return m;
  }, [jobs, near, city]);

  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return jobs
      .filter((j) => (showHidden ? j.status === "dismissed" : j.status === "new"))
      .filter((j) => !only || j.watch_id === only)
      .filter((j) => !near || nearby(j.location ?? "", city))
      .filter((j) => words.every((w) => `${j.role} ${j.company} ${j.location}`.toLowerCase().includes(w)))
      .sort((a, b) => (sort === "match" ? b.score - a.score : 0) || Date.parse(b.posted_at ?? b.first_seen) - Date.parse(a.posted_at ?? a.first_seen));
  }, [jobs, q, near, sort, only, showHidden, city]);
  const hidden = jobs.filter((j) => j.status === "dismissed").length;

  return (
    <div className="space-y-5">
      <header className="pt-2 fade-up">
        <h1 className="text-[2.6rem] font-bold leading-none">Discover<span className="text-clay">.</span></h1>
        <p className="mt-2 text-[1rem] text-muted">New jobs from companies you follow, ranked for {target ? <b className="text-ink">{target}</b> : "you"} - free, no AI credit used.</p>
      </header>

      {needsMigration && <div className="rounded-2xl bg-mustard-soft px-4 py-3 text-[0.9rem] text-mustard-ink">Run <b>supabase/013_apply_tools.sql</b> in Supabase to turn on Discover.</div>}

      {/* Follow a company */}
      <section className="card fade-up p-5 sm:p-6">
        <form onSubmit={follow} className="flex flex-wrap items-center gap-3">
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Company name, or its careers link (Greenhouse, Lever, Ashby)" className="field min-w-0 flex-1" style={{ minWidth: 240 }} />
          <button disabled={adding || !input.trim()} className="btn btn-clay h-11 px-5">{adding ? <Spinner /> : <Plus size={16} />} Follow company</button>
        </form>
        {msg && <p className={`mt-2.5 text-[0.86rem] font-medium ${msg.tone === "good" ? "text-good" : "text-bad"}`}>{msg.text}</p>}
        {followed.length ? (
          <div className="mt-4 flex flex-wrap gap-2">
            <button onClick={() => setOnly(null)} className={`rounded-full px-3.5 py-1.5 text-[0.84rem] font-semibold transition ${!only ? "bg-side text-cream" : "bg-line-2 text-ink hover:bg-brand-soft"}`}>All companies</button>
            {followed.map((f) => (
              <span key={f.id} className={`flex items-center gap-1 rounded-full py-1 pl-3.5 pr-1 text-[0.84rem] font-semibold transition ${only === f.id ? "bg-side text-cream" : "bg-line-2 text-ink"}`}>
                <button onClick={() => setOnly(only === f.id ? null : f.id)}>{f.name} <span className="opacity-70">{counts.get(f.id) ?? 0}</span></button>
                <button onClick={() => unfollow(f)} className="grid h-6 w-6 place-items-center rounded-full opacity-70 hover:bg-black/10 hover:opacity-100" aria-label={`Unfollow ${f.name}`} data-tip="Unfollow"><X size={13} /></button>
              </span>
            ))}
            {refreshing && <span className="flex items-center gap-1.5 text-[0.8rem] text-muted"><Spinner /> Checking for new jobs</span>}
          </div>
        ) : (
          <p className="mt-3 text-[0.86rem] text-muted">Follow the companies you&apos;d like to work at. Jobcraft reads their public job boards and shows every opening here, newest and best-fitting first.</p>
        )}
      </section>

      {/* Jobs */}
      {followed.length > 0 && (
        <section className="fade-up">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <label className="flex min-w-0 flex-1 items-center gap-2.5 rounded-full border border-line bg-card px-4" style={{ minWidth: 220 }}>
              <Search size={16} className="text-muted" />
              <input value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} placeholder="Search roles, teams or cities" className="h-11 min-w-0 flex-1 bg-transparent outline-none" />
            </label>
            <button onClick={() => setNear(!near)} className={`btn h-11 px-4 text-[0.88rem] ${near ? "btn-primary" : "btn-ghost"}`} data-tip={city ? `${city}, anywhere in India, or remote` : "India or remote"}><MapPin size={15} /> {near ? "Near me" : "All locations"}</button>
            <span className="flex rounded-full border border-line bg-card p-1">
              {(["match", "new"] as const).map((s) => (
                <button key={s} onClick={() => setSort(s)} className={`rounded-full px-4 py-1.5 text-[0.86rem] font-semibold ${sort === s ? "bg-side text-cream" : "text-ink"}`}>{s === "match" ? "Best match" : "Newest"}</button>
              ))}
            </span>
          </div>

          <ul className="card divide-y divide-line overflow-hidden">
            {list.slice(0, limit).map((j) => {
              const m = match(j.score);
              const appId = saved[j.id];
              return (
                <li key={j.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-3.5">
                  <span className="hidden w-[170px] shrink-0 sm:block"><CompanyWordmark name={j.company} jobUrl={null} height={22} iconSize={28} nameClass="truncate text-[0.92rem] font-bold text-ink" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-[1.02rem] font-bold text-ink" title={j.role}>{j.role}</span>
                    <span className="flex min-w-0 items-center gap-1.5 text-[0.84rem] text-muted">
                      <span className="truncate font-semibold text-ink sm:hidden">{j.company}</span>
                      {j.location && <span className="flex min-w-0 items-center gap-1 truncate"><MapPin size={12} className="shrink-0" />{j.location}</span>}
                      {j.posted_at && <span className="shrink-0" suppressHydrationWarning>· {ago(j.posted_at)}</span>}
                    </span>
                  </span>
                  <span className={`chip shrink-0 ${m.cls}`} data-tip={`Match ${j.score}/100: your target role in the title, and the location`}>{m.label}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    {appId ? (
                      <Link href={`/jobs/${appId}`} className="btn btn-ghost btn-sm text-good"><Check size={14} /> Saved · Open <ArrowRight size={13} /></Link>
                    ) : showHidden ? (
                      <button disabled={busy === j.id} onClick={() => act(j, "restore")} className="btn btn-ghost btn-sm">Show again</button>
                    ) : (
                      <button disabled={busy === j.id} onClick={() => act(j, "save")} className="btn btn-clay btn-sm">{busy === j.id ? <Spinner /> : <Plus size={14} />} Save</button>
                    )}
                    <a href={j.url} target="_blank" rel="noreferrer" className="btn btn-ghost h-9 w-9 px-0" aria-label="Open the listing" data-tip="Open the listing"><ExternalLink size={14} /></a>
                    {!showHidden && !appId && <button disabled={busy === j.id} onClick={() => act(j, "dismiss")} className="btn btn-ghost h-9 w-9 px-0" aria-label="Not for me" data-tip="Not for me - hide it"><X size={15} /></button>}
                  </span>
                </li>
              );
            })}
            {!list.length && <li className="px-5 py-10 text-center text-muted">{showHidden ? "Nothing hidden." : near ? "No open jobs near you at these companies. Try \"All locations\" or follow more companies." : "No open jobs match."}</li>}
          </ul>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[0.86rem] text-muted">
            <span>{list.length} job{list.length === 1 ? "" : "s"}{hidden && !showHidden ? ` · ${hidden} hidden` : ""}</span>
            <span className="flex gap-2">
              {(hidden > 0 || showHidden) && <button onClick={() => { setShowHidden(!showHidden); setLimit(PAGE); }} className="btn btn-ghost btn-sm">{showHidden ? "Back to open jobs" : "Show hidden"}</button>}
              {list.length > limit && <button onClick={() => setLimit(limit + PAGE)} className="btn btn-ghost btn-sm">Show more</button>}
            </span>
          </div>
        </section>
      )}
    </div>
  );
}

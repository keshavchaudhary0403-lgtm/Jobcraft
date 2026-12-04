"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, ExternalLink, MapPin, Plus, Search, SearchX, X } from "lucide-react";
import { CompanyWordmark } from "@/components/CompanyWordmark";
import { Spinner } from "@/components/client-ui";
import { SUGGESTED, nearby } from "@/lib/discover";
import { RoleSearch, type RoleSearchRow } from "./RoleSearch";

export type Followed = { id: string; name: string; ats: "greenhouse" | "lever" | "ashby"; slug: string; refreshed_at: string | null };
export type Found = { id: string; watch_id: string | null; kind: "follow" | "catalog"; company: string; role: string; location: string | null; url: string; posted_at: string | null; first_seen: string; score: number; status: "new" | "dismissed" | "saved" };

const ago = (d: string | null) => {
  if (!d) return "";
  const n = Math.floor((Date.now() - Date.parse(d)) / 864e5);
  return n <= 0 ? "today" : n === 1 ? "yesterday" : n < 30 ? `${n}d ago` : `${Math.floor(n / 30)}mo ago`;
};
const match = (s: number) => (s >= 70 ? { label: "Strong match", cls: "bg-good-soft text-good" } : s >= 40 ? { label: "Possible", cls: "bg-ocean-soft text-ocean" } : { label: "Low match", cls: "bg-line-2 text-muted" });
const PAGE = 40;

/**
 * Discover: follow companies (their public Greenhouse / Lever / Ashby boards) and see their open jobs,
 * ranked against your target role and city - free, no AI credit. Save the good ones to Jobcraft in one click.
 */
export function DiscoverClient({ followed: initialFollowed, jobs: initialJobs, city, catalog, needsMigration, initialQ = "", roleSearch }: { followed: Followed[]; jobs: Found[]; city: string | null; initialQ?: string; roleSearch?: { roles: string[]; recent: RoleSearchRow[] }; catalog: { companies: number; updated: string | null; stale: boolean } | null; needsMigration: "013" | "014" | "015" | null }) {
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

  // Typeahead: suggested companies that match (instant) + public job boards found under the typed name.
  type Board = { ats: string; slug: string; name: string; jobs: number; india: number };
  const [open, setOpen] = useState(false);
  const [boards, setBoards] = useState<{ q: string; list: Board[] } | null>(null);
  const cache = useRef(new Map<string, Board[]>());
  const query = input.trim();
  const isLink = /^https?:\/\/|\.(io|co|com)\//i.test(query);
  useEffect(() => {
    if (query.length < 2 || isLink) return;
    const hit = cache.current.get(query.toLowerCase());
    const t = setTimeout(async () => {
      const list = hit ?? (await fetch(`/api/discover/search?q=${encodeURIComponent(query)}`).then((r) => r.json()).then((r) => r.boards ?? []).catch(() => []));
      cache.current.set(query.toLowerCase(), list);
      setBoards({ q: query, list });
    }, hit ? 0 : 450);
    return () => clearTimeout(t);
  }, [query, isLink]);
  const sugMatches = query.length >= 1 ? SUGGESTED.filter((c) => c.name.toLowerCase().includes(query.toLowerCase())) : [];
  const searching = query.length >= 2 && !isLink && boards?.q !== query;
  const found = boards?.q === query ? boards.list.filter((b) => !sugMatches.some((c) => c.slug === b.slug && c.ats === b.ats)) : [];
  const BOARD_URL: Record<string, string> = { greenhouse: "https://boards.greenhouse.io/", lever: "https://jobs.lever.co/", ashby: "https://jobs.ashbyhq.com/" };
  async function followBoard(b: Board) {
    setOpen(false);
    setBusy(`b:${b.ats}:${b.slug}`);
    setMsg(null);
    const r = await fetch("/api/discover/companies", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ input: BOARD_URL[b.ats] + b.slug }) }).then((x) => x.json()).catch(() => ({ error: "Couldn't reach Jobcraft." }));
    setBusy(null);
    if (r.error) return setMsg({ tone: "bad", text: r.error });
    setInput("");
    setMsg({ tone: "good", text: `Following ${r.watch.name} - ${r.jobs} open job${r.jobs === 1 ? "" : "s"}.` });
    router.refresh();
  }
  const isFollowed = (ats: string, slug: string) => followed.some((f) => f.ats === ats && f.slug === slug);

  // New data from the server (after following a company or a refresh) replaces the local copy.
  const [prev, setPrev] = useState({ initialJobs, initialFollowed });
  if (prev.initialJobs !== initialJobs || prev.initialFollowed !== initialFollowed) {
    setPrev({ initialJobs, initialFollowed });
    setJobs(initialJobs);
    setFollowed(initialFollowed);
  }

  // Jobcraft's catalog: if the daily crawl hasn't run today, read a batch of companies now.
  const [catalogBusy, setCatalogBusy] = useState(!!catalog?.stale && !needsMigration);
  useEffect(() => {
    if (!catalogBusy) return;
    fetch("/api/discover/catalog", { method: "POST" })
      .then((r) => r.json())
      .then((r: { crawled?: number }) => { if (r.crawled) router.refresh(); })
      .catch(() => {})
      .finally(() => setCatalogBusy(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  async function follow(e: React.FormEvent | null, suggested?: string) {
    e?.preventDefault();
    if (!suggested && !input.trim()) return;
    if (suggested) setBusy(`s:${suggested}`); else setAdding(true);
    setMsg(null);
    const r = await fetch("/api/discover/companies", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(suggested ? { suggested } : { input }) }).then((x) => x.json()).catch(() => ({ error: "Couldn't reach Jobcraft." }));
    setAdding(false);
    setBusy(null);
    if (r.error) return setMsg({ tone: "bad", text: r.error });
    if (!suggested) setInput("");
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
    const r = await fetch("/api/discover/jobs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: j.id, kind: j.kind, action }) }).then((x) => x.json()).catch(() => ({ error: "Couldn't reach Jobcraft." }));
    setBusy(null);
    if (r.error) return setMsg({ tone: "bad", text: r.error });
    if (action === "save") setSaved((s) => ({ ...s, [j.id]: r.appId }));
    else setJobs((l) => l.map((x) => (x.id === j.id ? { ...x, status: action === "dismiss" ? "dismissed" : "new" } : x)));
  }

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const j of jobs) if (j.watch_id && j.status === "new" && (!near || nearby(j.location ?? "", city))) m.set(j.watch_id, (m.get(j.watch_id) ?? 0) + 1);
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
  const more = SUGGESTED.filter((c) => !followed.some((f) => f.slug === c.slug && f.ats === c.ats));

  return (
    <div className="space-y-5">
      <header className="pt-2 fade-up">
        <h1 className="text-[2.6rem] font-bold leading-none">Discover<span className="text-clay">.</span></h1>
        <p className="mt-2 text-[1rem] text-muted">Open jobs at companies you follow, ranked for you.</p>
      </header>

      {needsMigration && <div className="rounded-2xl bg-mustard-soft px-4 py-3 text-[0.9rem] text-mustard-ink">Run <b>{{ "013": "supabase/013_apply_tools.sql", "014": "supabase/014_discover_grants.sql", "015": "supabase/015_job_catalog.sql" }[needsMigration]}</b> in Supabase to finish setting up Discover.</div>}

      {/* Follow a company */}
      <section className="card fade-up p-5 sm:p-6">
        <form onSubmit={(e) => { setOpen(false); follow(e); }} className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-0 flex-1" style={{ minWidth: 240 }}>
            <input
              value={input}
              onChange={(e) => { setInput(e.target.value); setOpen(true); }}
              onFocus={() => setOpen(true)}
              onBlur={() => setTimeout(() => setOpen(false), 150)}
              onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
              placeholder="Search a company or paste its careers link"
              className="field w-full"
              autoComplete="off"
            />
            {open && query.length >= 2 && !isLink && (
              <div className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-2xl border border-line bg-card shadow-[0_24px_50px_-24px_rgba(0,30,70,.45)]">
                {[...sugMatches.map((c) => ({ key: `s:${c.slug}`, name: c.name, sub: "Suggested · hiring in India", followed: isFollowed(c.ats, c.slug), go: () => { setOpen(false); follow(null, c.slug); } })),
                  ...found.map((b) => ({ key: `b:${b.ats}:${b.slug}`, name: b.name, sub: `${b.jobs} open job${b.jobs === 1 ? "" : "s"}${b.india ? ` · ${b.india} in India or remote` : " · none in India right now"}`, followed: isFollowed(b.ats, b.slug), go: () => followBoard(b) }))].map((r) => (
                  <button key={r.key} type="button" disabled={r.followed || !!busy} onMouseDown={(e) => e.preventDefault()} onClick={r.go} className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-brand-soft/60 disabled:opacity-60">
                    <span className="w-[150px] shrink-0"><CompanyWordmark name={r.name} jobUrl={null} height={20} iconSize={26} nameClass="truncate text-[0.9rem] font-bold text-ink" /></span>
                    <span className="min-w-0 flex-1 truncate text-[0.82rem] text-muted">{r.sub}</span>
                    <span className="shrink-0 text-[0.82rem] font-semibold text-brand">{r.followed ? "Following" : busy === r.key ? <Spinner size={13} /> : <span className="flex items-center gap-1"><Plus size={13} /> Follow</span>}</span>
                  </button>
                ))}
                {searching && <div className="flex items-center gap-2 px-4 py-3 text-[0.84rem] text-muted"><Spinner size={13} /> Searching...</div>}
                {!searching && !sugMatches.length && !found.length && (
                  <div className="flex items-start gap-3 px-4 py-3.5">
                    <SearchX size={18} className="mt-0.5 shrink-0 text-muted" />
                    <span className="text-[0.84rem] text-muted"><b className="text-ink">No job board found for &quot;{query}&quot;.</b> Save its jobs from LinkedIn or Naukri with the extension.</span>
                  </div>
                )}
              </div>
            )}
          </div>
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
        ) : null}
        {(followed.length > 0 || jobs.length > 0) && more.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <span className="mr-1 text-[0.8rem] font-semibold text-muted">More to follow</span>
            {more.slice(0, 8).map((c) => (
              <button key={c.slug} disabled={!!busy} onClick={() => follow(null, c.slug)} className="flex items-center gap-1 rounded-full border border-line bg-card px-3 py-1 text-[0.82rem] font-semibold text-ink transition hover:border-brand/40 hover:text-brand">
                {busy === `s:${c.slug}` ? <Spinner size={12} /> : <Plus size={13} />} {c.name}
              </button>
            ))}
          </div>
        )}
      </section>

      {roleSearch && !needsMigration && <RoleSearch roles={roleSearch.roles} city={city} recent={roleSearch.recent} />}

      {/* Before following anyone: suggested companies (public job boards with openings in India) */}
      {!followed.length && !jobs.length && !needsMigration && (
        <section className="fade-up space-y-5">
          {([["india", "Indian companies hiring now"], ["global", "Global companies hiring in India"]] as const).map(([g, title]) => (
            <div key={g}>
              <h2 className="mb-3 text-[1.25rem] font-bold">{title}</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {SUGGESTED.filter((c) => c.group === g).map((c) => (
                  <div key={c.slug} className="card card-hover flex items-center justify-between gap-3 px-4 py-3.5">
                    <span className="min-w-0"><CompanyWordmark name={c.name} jobUrl={null} height={24} iconSize={30} nameClass="truncate text-[0.95rem] font-bold text-ink" /></span>
                    <button disabled={!!busy} onClick={() => follow(null, c.slug)} className="btn btn-ghost h-8 shrink-0 px-3 text-[0.8rem]" aria-label={`Follow ${c.name}`}>
                      {busy === `s:${c.slug}` ? <Spinner size={13} /> : <Plus size={14} />} Follow
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Jobs */}
      {(followed.length > 0 || jobs.length > 0 || catalogBusy) && (
        <section className="fade-up">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="flex flex-wrap items-center gap-2 text-[1.3rem] font-bold leading-none">
              Jobs for you
              {initialQ && (
                <Link href="/discover" className="flex items-center gap-1 rounded-full bg-brand-soft px-3 py-1 text-[0.8rem] font-semibold text-brand hover:bg-brand-soft/70" data-tip="Ranked for this role (from your Career map). Click to rank for your target role again.">
                  Ranked for: {initialQ} <X size={13} />
                </Link>
              )}
            </h2>
            {catalogBusy && <span className="flex items-center gap-1.5 text-[0.8rem] text-muted"><Spinner size={12} /> Updating jobs</span>}
            {!catalogBusy && catalog?.updated && <span className="text-[0.8rem] text-muted" suppressHydrationWarning>{catalog.companies} companies · updated {new Date(catalog.updated).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>}
          </div>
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
                  <span className={`chip shrink-0 ${m.cls}`} data-tip={`Match ${j.score}/100: how much of the role you want is in this job title (and whether you can work there)`}>{m.label}</span>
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

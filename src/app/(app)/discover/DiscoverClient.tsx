"use client";

import { useState } from "react";
import { ArrowUpRight, Clock, Globe, MapPin, Puzzle, Rocket, Search } from "lucide-react";
import { SourceIcon } from "@/components/SourceIcon";
import { jobSource } from "@/lib/job-source";
import { RoleSearch, type RoleSearchRow } from "./RoleSearch";

type Fresh = "1" | "7" | "any";
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const enc = encodeURIComponent;
/** Each site names a city its own way; "Delhi / NCR" in particular. */
const NCR = /ncr|delhi|gurgaon|gurugram|noida/i;
const cityFor = (site: "linkedin" | "naukri" | "plain", c: string) => {
  const city = c.trim();
  if (!city) return "";
  if (/ncr/i.test(city) || (NCR.test(city) && city.includes("/"))) return site === "linkedin" ? "Greater Delhi Area" : site === "naukri" ? "delhi-ncr" : "Delhi";
  return site === "naukri" ? slug(city) : city.split("/")[0].trim();
};

/** One-click searches on the sites job seekers already use - already filtered to the role, city and freshness. */
const SITES: { name: string; url: string; note: string; fresh: boolean; build: (q: string, city: string, f: Fresh) => string }[] = [
  {
    name: "LinkedIn", url: "https://www.linkedin.com", note: "Most roles · Easy Apply", fresh: true,
    build: (q, c, f) => `https://www.linkedin.com/jobs/search/?keywords=${enc(q)}&location=${enc(cityFor("linkedin", c) || "India")}${f === "any" ? "" : `&f_TPR=r${Number(f) * 86400}`}`,
  },
  {
    name: "Naukri", url: "https://www.naukri.com", note: "Biggest in India", fresh: true,
    build: (q, c, f) => `https://www.naukri.com/${slug(q)}-jobs${c ? `-in-${cityFor("naukri", c)}` : ""}?k=${enc(q)}${c ? `&l=${enc(cityFor("naukri", c).replace(/-/g, " "))}` : ""}${f === "any" ? "" : `&jobAge=${f}`}`,
  },
  {
    name: "Indeed", url: "https://in.indeed.com", note: "Company and agency posts", fresh: true,
    build: (q, c, f) => `https://in.indeed.com/jobs?q=${enc(q)}&l=${enc(cityFor("plain", c) || "India")}${f === "any" ? "" : `&fromage=${f}`}`,
  },
  {
    name: "Glassdoor", url: "https://www.glassdoor.co.in", note: "With company ratings", fresh: true,
    build: (q, c, f) => `https://www.glassdoor.co.in/Job/jobs.htm?sc.keyword=${enc(q)}&locKeyword=${enc(cityFor("plain", c) || "India")}${f === "any" ? "" : `&fromAge=${f}`}`,
  },
  {
    name: "Foundit", url: "https://www.foundit.in", note: "Formerly Monster India", fresh: false,
    build: (q, c) => `https://www.foundit.in/srp/results?query=${enc(q)}${c ? `&locations=${enc(cityFor("plain", c))}` : ""}`,
  },
  {
    name: "Google Jobs", url: "https://www.google.com", note: "Also company careers pages", fresh: false,
    build: (q, c) => `https://www.google.com/search?q=${enc(`${q} jobs ${c ? cityFor("plain", c) : "India"}`)}&ibp=htl;jobs`,
  },
];
const FRESH: [Fresh, string][] = [["1", "Past 24 hours"], ["7", "Past week"], ["any", "Any time"]];

/**
 * Discover: pick a role and open that search on LinkedIn, Naukri, Indeed and more - save jobs from there with the
 * Jobcraft extension. Or let Jobcraft search the whole web for it (uses AI credit).
 */
export function DiscoverClient({ roles, initialRole, city: profileCity, recent }: { roles: string[]; initialRole: string; city: string | null; recent: RoleSearchRow[] }) {
  const [tab, setTab] = useState<"find" | "web">("find");
  const [role, setRole] = useState(initialRole);
  const [city, setCity] = useState(profileCity?.split(/[,(]/)[0].trim() ?? "");
  const [fresh, setFresh] = useState<Fresh>("1");
  const q = role.trim();

  const TABS = [
    { key: "find" as const, label: "Find jobs", icon: Rocket },
    { key: "web" as const, label: "Search the web", icon: Globe },
  ];
  const railTitle = "mb-2 text-[0.72rem] font-bold uppercase tracking-[0.12em] text-muted";

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4 pt-2 fade-up">
        <div>
          <h1 className="text-[2.6rem] font-bold leading-none">Discover<span className="text-clay">.</span></h1>
          <p className="mt-2 text-[1rem] text-muted">Open the right search on every job site, in one click.</p>
        </div>
        <nav className="flex gap-1 rounded-full border border-line bg-card p-1" aria-label="Discover sections">
          {TABS.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)} aria-current={tab === t.key} className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-[0.88rem] font-semibold transition ${tab === t.key ? "bg-side text-cream" : "text-ink hover:bg-line-2"}`}>
              <t.icon size={15} /> {t.label}
            </button>
          ))}
        </nav>
      </header>

      {tab === "web" && <RoleSearch roles={roles} city={profileCity} recent={recent} />}

      {tab === "find" && (
        <div className="grid items-start gap-5 fade-up lg:grid-cols-[300px_minmax(0,1fr)]">
          {/* What to search */}
          <aside className="card space-y-5 p-4 lg:sticky lg:top-4">
            <div className="space-y-2.5">
              <div className={railTitle}>Role</div>
              <label className="flex items-center gap-2 rounded-2xl border border-line bg-bg px-3.5">
                <Search size={15} className="shrink-0 text-muted" />
                <input value={role} onChange={(e) => setRole(e.target.value)} placeholder="e.g. Regional Operations Head" aria-label="Role" className="h-11 min-w-0 flex-1 bg-transparent text-[0.92rem] outline-none" />
              </label>
              <label className="flex items-center gap-2 rounded-2xl border border-line bg-bg px-3.5">
                <MapPin size={15} className="shrink-0 text-muted" />
                <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City (blank = all India)" aria-label="City" className="h-11 min-w-0 flex-1 bg-transparent text-[0.92rem] outline-none" />
              </label>
            </div>
            <div>
              <div className={railTitle}>Posted</div>
              <div className="grid grid-cols-3 gap-1 rounded-2xl bg-line-2 p-1">
                {FRESH.map(([v, label]) => (
                  <button key={v} onClick={() => setFresh(v)} className={`rounded-xl px-1 py-1.5 text-[0.78rem] font-semibold leading-tight ${fresh === v ? "bg-side text-cream" : "text-ink"}`}>{label}</button>
                ))}
              </div>
            </div>
            {roles.length > 0 && (
              <div>
                <div className={railTitle}>Your roles</div>
                <div className="space-y-0.5">
                  {roles.map((r) => (
                    <button key={r} onClick={() => setRole(r)} className={`block w-full truncate rounded-xl px-3 py-1.5 text-left text-[0.86rem] font-semibold transition ${q === r ? "bg-brand-soft text-brand" : "text-ink hover:bg-line-2"}`} title={r}>{r}</button>
                  ))}
                </div>
              </div>
            )}
          </aside>

          {/* The sites */}
          <section className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[1.2rem] font-bold leading-none">
                {q ? <>Search for <span className="text-brand">{q}</span></> : "Pick a role"}
                {q && <span className="text-muted"> · {city || "India"} · {FRESH.find(([v]) => v === fresh)?.[1].toLowerCase()}</span>}
              </h2>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {SITES.map((s) => {
                const src = jobSource(s.url);
                const href = q ? s.build(q, city.trim(), fresh) : s.url;
                return (
                  <a key={s.name} href={href} target="_blank" rel="noreferrer" className="card card-hover group flex items-center gap-3 p-4">
                    <SourceIcon src={src.icon ? src : { ...src, icon: new URL(s.url).hostname.replace(/^www\./, "") }} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-display text-[1.05rem] font-bold text-ink">{s.name}</span>
                      <span className="block truncate text-[0.8rem] text-muted">{s.note}{!s.fresh && fresh !== "any" ? " · no date filter" : ""}</span>
                    </span>
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-soft text-brand transition group-hover:bg-brand group-hover:text-white"><ArrowUpRight size={16} /></span>
                  </a>
                );
              })}
            </div>
            <div className="flex flex-wrap items-start gap-3 rounded-2xl bg-brand-soft/60 px-4 py-3.5 text-[0.88rem]">
              <Puzzle size={18} className="mt-0.5 shrink-0 text-brand" />
              <p className="min-w-0 flex-1 text-ink">
                <b>Found a good one?</b> Open the job and press the <b>Jobcraft</b> extension to save it here with the full description - then decode it, check your fit and tailor your resume.
              </p>
            </div>
            <p className="flex items-center gap-1.5 text-[0.8rem] text-muted"><Clock size={13} /> Tip: check &quot;Past 24 hours&quot; once a day - early applicants get seen first.</p>
          </section>
        </div>
      )}
    </div>
  );
}

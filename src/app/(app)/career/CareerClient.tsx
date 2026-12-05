"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowUpRight, Check, ChevronDown, CircleDashed, Compass, IndianRupee, Map as MapIcon, RotateCcw, Sparkles, Target } from "lucide-react";
import type { CareerMap } from "@/lib/tasks";
import { Spinner, Working, useAsk } from "@/components/client-ui";
import { useGenerate } from "@/components/useGenerate";
import { createClient } from "@/lib/supabase/client";

type MapData = CareerMap & { made_at?: string; goal?: string };
/** Maps made before the shorter format have a 2-3 sentence summary: the banner shows the first. */
const firstSentence = (t: string) => t.match(/^.+?[.!?](?=\s|$)/)?.[0] ?? t;
const tone = (fit: number) => (fit >= 75 ? { bar: "bg-good", text: "text-good", label: "Ready now" } : fit >= 55 ? { bar: "bg-ocean", text: "text-ocean", label: "Within reach" } : { bar: "bg-clay", text: "text-clay", label: "Stretch" });

/**
 * Career map (step zero): from the resume, the 4-5 roles the user can credibly go for, how ready they are,
 * the pay band in India, what's missing and what to do next - and one click to search for those jobs.
 */
export function CareerClient({ initial, target, hasResume, userId }: { initial: MapData | null; target: string | null; hasResume: boolean; userId: string }) {
  const router = useRouter();
  const [map, setMap] = useState<MapData | null>(initial);
  const [goal, setGoal] = useState(initial?.goal ?? "");
  const [targetRole, setTargetRole] = useState(target);
  const { run, busy, error } = useGenerate<CareerMap>("career_map");
  const [ask, dialog] = useAsk();
  const [sel, setSel] = useState(0);
  const [proof, setProof] = useState(false);
  const role = map?.roles[Math.min(sel, (map?.roles.length ?? 1) - 1)];

  async function make() {
    if (map && (await ask({ title: "Remake your career map?", body: "A new map replaces this one. Uses AI credit.", confirm: "Remake" })) === null) return;
    const res = await run(goal.trim() ? { goal: goal.trim() } : undefined);
    if (res) { setMap({ ...res, goal, made_at: new Date().toISOString() }); setSel(0); }
  }

  async function setTarget(title: string) {
    setTargetRole(title);
    await createClient().from("profiles").update({ target_role: title }).eq("id", userId);
    router.refresh();
  }

  return (
    <div className="space-y-5">
      {dialog}
      <header className="flex flex-wrap items-end justify-between gap-4 pt-2 fade-up">
        <div>
          <h1 className="text-[2.6rem] font-bold leading-none">Career map<span className="text-clay">.</span></h1>
          <p className="mt-2 text-[1rem] text-muted">The roles you can credibly go for next, and what it takes.</p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <input value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="What do you want next? (optional)" aria-label="What do you want next? (optional)" className="field h-11 min-w-0 flex-1 sm:w-[320px] sm:flex-none" />
          <button className="btn btn-clay h-11 px-5" onClick={make} disabled={busy || !hasResume}>
            {busy ? <Spinner /> : map ? <RotateCcw size={15} /> : <Sparkles size={15} />} {map ? "Remake" : "Make my career map"}
          </button>
        </div>
      </header>
      {!hasResume && <p className="text-[0.86rem] text-mustard-ink">Add your resume in <Link href="/profile" className="font-semibold underline">My profile</Link> first - the map is built from it.</p>}
      {error && <p className="flex items-center gap-1.5 text-sm text-bad"><AlertCircle size={14} /> {error}</p>}

      {busy && !map ? (
        <Working title="Mapping your next roles" steps={["Reading your resume...", "Matching it to roles in the Indian market...", "Pay bands, gaps and next steps..."]} />
      ) : map ? (
        <div className={`space-y-5 transition ${busy ? "opacity-50" : ""}`}>
          <section className="dark-card hero-band fade-up p-5 text-white sm:px-6">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
              <div className="min-w-0 flex-1" style={{ minWidth: 260 }}>
                <div className="flex items-center gap-2 text-[0.76rem] font-semibold uppercase tracking-[0.14em] text-white/75"><MapIcon size={13} /> Where you stand</div>
                <p className="mt-1.5 text-[1.05rem] font-semibold leading-snug">{firstSentence(map.summary)}</p>
              </div>
              <div className="flex gap-2">
                {(["Ready now", "Within reach", "Stretch"] as const).map((label, n) => (
                  <div key={label} data-tone={n} className="stat-tile w-[88px] rounded-2xl px-2 py-2.5 text-center">
                    <div className="font-display text-[1.5rem] font-bold leading-none tabular-nums">{map.roles.filter((r) => tone(r.fit).label === label).length}</div>
                    <div className="mt-1 text-[0.72rem] text-white/85">{label}</div>
                  </div>
                ))}
              </div>
            </div>
            {map.strengths.length > 0 && (
              <div className="mt-3">
                <button onClick={() => setProof(!proof)} aria-expanded={proof} className="flex items-center gap-1 text-[0.82rem] font-semibold text-white/85 hover:text-white">
                  <ChevronDown size={14} className={`transition ${proof ? "rotate-180" : ""}`} /> Your proof ({map.strengths.length})
                </button>
                {proof && (
                  <ul className="mt-2 grid gap-x-6 gap-y-1.5 text-[0.86rem] text-white/90 md:grid-cols-2">
                    {map.strengths.map((s) => <li key={s} className="flex gap-2"><Check size={14} className="mt-0.5 shrink-0 text-[var(--hero-accent)]" /> {s}</li>)}
                  </ul>
                )}
              </div>
            )}
          </section>

          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
            {/* Roles, best fit first */}
            <section className="card fade-up p-2">
              <div className="px-3 pb-1 pt-2 text-[0.74rem] font-bold uppercase tracking-[0.12em] text-muted">Your next roles</div>
              <ul>
                {map.roles.map((r, i) => {
                  const t = tone(r.fit);
                  const on = i === sel;
                  const isTarget = targetRole?.toLowerCase() === r.title.toLowerCase();
                  return (
                    <li key={r.title}>
                      <button onClick={() => { setSel(i); if (window.innerWidth < 1024) requestAnimationFrame(() => document.getElementById("role-detail")?.scrollIntoView({ behavior: "smooth", block: "start" })); }} data-on={on} className={`w-full rounded-2xl px-3 py-3 text-left transition ${on ? "bg-brand-soft" : "hover:bg-line-2/60"}`}>
                        <span className="flex items-start gap-3">
                          <span className="min-w-0 flex-1">
                            <span className={`block text-[0.95rem] font-bold leading-snug ${on ? "text-brand" : "text-ink"}`}>{r.title}</span>
                            <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[0.78rem] text-muted">
                              <span>{r.level}</span>
                              {isTarget && <span className="flex items-center gap-0.5 font-semibold text-good"><Target size={11} /> Target</span>}
                            </span>
                          </span>
                          <span className={`shrink-0 font-display text-[1.15rem] font-bold leading-none tabular-nums ${t.text}`}>{r.fit}<span className="text-[0.6em]">%</span></span>
                        </span>
                        <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-line-2"><span className={`block h-full rounded-full ${t.bar}`} style={{ width: `${r.fit}%` }} /></span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>

            {/* The role in focus */}
            {role && (() => {
              const t = tone(role.fit);
              const term = role.search_terms[0] ?? role.title;
              const isTarget = targetRole?.toLowerCase() === role.title.toLowerCase();
              return (
                <section key={role.title} id="role-detail" className="card fade-up scroll-mt-24 p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h2 className="text-[1.5rem] font-bold leading-tight">{role.title}</h2>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[0.84rem]">
                        <span className="chip bg-line-2 text-ink">{role.level}</span>
                        <span className="chip bg-good-soft text-good"><IndianRupee size={12} /> {role.salary_band}</span>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className={`font-display text-[2.2rem] font-bold leading-none tabular-nums ${t.text}`}>{role.fit}<span className="text-[0.55em]">%</span></div>
                      <div className={`text-[0.8rem] font-semibold ${t.text}`}>{t.label}</div>
                    </div>
                  </div>
                  <div className="mt-4 h-2 overflow-hidden rounded-full bg-line-2"><div className={`h-full rounded-full ${t.bar}`} style={{ width: `${role.fit}%` }} /></div>

                  <p className="mt-5 flex gap-2.5 text-[0.95rem] leading-relaxed text-ink"><Check size={17} className="mt-0.5 shrink-0 text-good" /> {role.why}</p>

                  <div className="mt-5 grid gap-4 md:grid-cols-2">
                    {role.gaps.length > 0 && (
                      <div className="rounded-2xl bg-clay-soft/60 p-4">
                        <div className="text-[0.74rem] font-bold uppercase tracking-[0.12em] text-clay-ink">To close</div>
                        <ul className="mt-2 space-y-2 text-[0.88rem]">
                          {role.gaps.map((g) => <li key={g} className="flex gap-2"><CircleDashed size={15} className="mt-0.5 shrink-0 text-clay" /> {g}</li>)}
                        </ul>
                      </div>
                    )}
                    {role.next_steps.length > 0 && (
                      <div className="rounded-2xl bg-brand-soft/60 p-4">
                        <div className="text-[0.74rem] font-bold uppercase tracking-[0.12em] text-brand">Next steps</div>
                        <ol className="mt-2 space-y-2 text-[0.88rem]">
                          {role.next_steps.map((g, n) => <li key={g} className="flex gap-2"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand text-[0.7rem] font-bold text-white">{n + 1}</span> {g}</li>)}
                        </ol>
                      </div>
                    )}
                  </div>

                  <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-line pt-5">
                    <Link href={`/discover?q=${encodeURIComponent(term)}`} className="btn btn-clay h-10 px-4"><Compass size={15} /> Find jobs</Link>
                    <button onClick={() => setTarget(role.title)} disabled={isTarget} className="btn btn-ghost h-10 px-4" data-tip="Jobcraft ranks jobs, tailors your resume and rewrites LinkedIn for your target role">
                      {isTarget ? <><Check size={15} /> Your target</> : <><Target size={15} /> Make target</>}
                    </button>
                    <span className="ml-auto flex gap-2">
                      <a href={`https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(term)}&location=India`} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">LinkedIn <ArrowUpRight size={13} /></a>
                      <a href={`https://www.naukri.com/${term.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-jobs`} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">Naukri <ArrowUpRight size={13} /></a>
                    </span>
                  </div>
                </section>
              );
            })()}
          </div>
          {map.made_at && <p className="text-[0.8rem] text-muted" suppressHydrationWarning>Made {new Date(map.made_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} from your resume. Pay bands are typical fixed CTC in India, a guide rather than a quote.</p>}
        </div>
      ) : (
        <section className="grid gap-4 md:grid-cols-3">
          {[["Roles that fit", "4-5 roles you can credibly apply for, best fit first"], ["How ready you are", "An honest readiness score and pay band for each"], ["What to do next", "The gaps to close and the jobs to search for"]].map(([t, s], i) => (
            <div key={t} className="card p-5">
              <span data-tone={i} className="tone-chip grid h-9 w-9 place-items-center rounded-xl bg-line-2 font-display font-bold">{i + 1}</span>
              <h3 className="mt-3 font-bold">{t}</h3>
              <p className="mt-1 text-[0.88rem] text-muted">{s}</p>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

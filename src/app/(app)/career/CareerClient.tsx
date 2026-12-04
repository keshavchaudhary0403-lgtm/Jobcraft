"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowUpRight, Check, Compass, Map as MapIcon, RotateCcw, Sparkles, Target } from "lucide-react";
import type { CareerMap } from "@/lib/tasks";
import { Spinner, Working, useAsk } from "@/components/client-ui";
import { useGenerate } from "@/components/useGenerate";
import { createClient } from "@/lib/supabase/client";

type MapData = CareerMap & { made_at?: string; goal?: string };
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

  async function make() {
    if (map && (await ask({ title: "Remake your career map?", body: "A new map replaces this one. Uses AI credit.", confirm: "Remake" })) === null) return;
    const res = await run(goal.trim() ? { goal: goal.trim() } : undefined);
    if (res) setMap({ ...res, goal, made_at: new Date().toISOString() });
  }

  async function setTarget(title: string) {
    setTargetRole(title);
    await createClient().from("profiles").update({ target_role: title }).eq("id", userId);
    router.refresh();
  }

  return (
    <div className="space-y-5">
      {dialog}
      <header className="pt-2 fade-up">
        <h1 className="text-[2.6rem] font-bold leading-none">Career map<span className="text-clay">.</span></h1>
        <p className="mt-2 text-[1rem] text-muted">The roles you can credibly go for next, and what it takes to get there.</p>
      </header>

      <section className="card fade-up p-5 sm:p-6">
        <label className="label">What do you want next? <span className="text-faint">· optional</span></label>
        <div className="flex flex-wrap gap-3">
          <input value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="e.g. Step up to a regional role, or move into a startup" className="field min-w-0 flex-1" style={{ minWidth: 240 }} />
          <button className="btn btn-clay h-11 px-5" onClick={make} disabled={busy || !hasResume}>
            {busy ? <Spinner /> : map ? <RotateCcw size={15} /> : <Sparkles size={15} />} {map ? "Remake my map" : "Make my career map"}
          </button>
        </div>
        {!hasResume && <p className="mt-2 text-[0.86rem] text-mustard-ink">Add your resume in <Link href="/profile" className="font-semibold underline">My profile</Link> first - the map is built from it.</p>}
        {error && <p className="mt-2 flex items-center gap-1.5 text-sm text-bad"><AlertCircle size={14} /> {error}</p>}
      </section>

      {busy && !map ? (
        <Working title="Mapping your next roles" steps={["Reading your resume...", "Matching it to roles in the Indian market...", "Pay bands, gaps and next steps..."]} />
      ) : map ? (
        <div className={`space-y-5 transition ${busy ? "opacity-50" : ""}`}>
          <section className="dark-card hero-band fade-up p-6 text-white">
            <div className="flex items-center gap-2 text-[0.8rem] font-semibold uppercase tracking-[0.14em] text-white/80"><MapIcon size={14} /> Where you stand</div>
            <p className="mt-2 max-w-3xl text-[1.1rem] leading-relaxed">{map.summary}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {map.strengths.map((s) => <span key={s} className="rounded-full bg-white/12 px-3 py-1 text-[0.84rem] font-semibold ring-1 ring-white/15">{s}</span>)}
            </div>
          </section>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {map.roles.map((r) => {
              const t = tone(r.fit);
              const isTarget = targetRole?.toLowerCase() === r.title.toLowerCase();
              return (
                <section key={r.title} className="card fade-up flex flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-[1.15rem] font-bold leading-tight">{r.title}</h2>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[0.8rem]">
                        <span className="chip bg-line-2 text-ink">{r.level}</span>
                        <span className="font-semibold text-ink">{r.salary_band}</span>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className={`font-display text-[1.6rem] font-bold leading-none tabular-nums ${t.text}`}>{r.fit}<span className="text-[0.6em]">%</span></div>
                      <div className={`text-[0.72rem] font-semibold ${t.text}`}>{t.label}</div>
                    </div>
                  </div>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line-2"><div className={`h-full rounded-full ${t.bar}`} style={{ width: `${r.fit}%` }} /></div>
                  <p className="mt-3 text-[0.9rem] text-slate-700">{r.why}</p>
                  {r.gaps.length > 0 && (
                    <div className="mt-3">
                      <div className="text-[0.74rem] font-bold uppercase tracking-[0.12em] text-muted">To close</div>
                      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[0.86rem] marker:text-faint">{r.gaps.map((g) => <li key={g}>{g}</li>)}</ul>
                    </div>
                  )}
                  {r.next_steps.length > 0 && (
                    <div className="mt-3">
                      <div className="text-[0.74rem] font-bold uppercase tracking-[0.12em] text-muted">Next steps</div>
                      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[0.86rem] marker:text-faint">{r.next_steps.map((g) => <li key={g}>{g}</li>)}</ul>
                    </div>
                  )}
                  <div className="mt-auto flex flex-wrap gap-2 pt-4">
                    <Link href={`/discover?q=${encodeURIComponent(r.search_terms[0] ?? r.title)}`} className="btn btn-clay btn-sm"><Compass size={14} /> Find jobs</Link>
                    <a href={`https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(r.search_terms[0] ?? r.title)}&location=India`} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">LinkedIn <ArrowUpRight size={13} /></a>
                    <a href={`https://www.naukri.com/${(r.search_terms[0] ?? r.title).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-jobs`} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">Naukri <ArrowUpRight size={13} /></a>
                    <button onClick={() => setTarget(r.title)} disabled={isTarget} className="btn btn-ghost btn-sm" data-tip="Jobcraft ranks jobs, tailors your resume and rewrites LinkedIn for your target role">
                      {isTarget ? <><Check size={14} /> Your target</> : <><Target size={14} /> Make target</>}
                    </button>
                  </div>
                </section>
              );
            })}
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

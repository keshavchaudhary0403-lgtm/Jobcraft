"use client";

import { useState } from "react";
import { AlertCircle, ArrowUpRight, FileText, GraduationCap, Handshake, RotateCcw, Sparkles, Users, Briefcase } from "lucide-react";
import type { Application } from "@/lib/types";
import type { CoverLetter, Referral } from "@/lib/tasks";
import { CopyButton, Spinner, useAsk } from "@/components/client-ui";
import { useGenerate } from "@/components/useGenerate";

const people = (q: string, network?: boolean) =>
  `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(q)}${network ? `&network=${encodeURIComponent('["F","S"]')}` : ""}`;

/**
 * Outreach tab, second row: get a referral (who to ask - LinkedIn searches built from the user's own colleges,
 * past employers and the right teams - plus ready-to-send asks) and a cover letter for this job.
 */
export function ReferralCover({ app, onUpdate }: { app: Application; onUpdate: (p: Partial<Application>) => void }) {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <ReferralCard app={app} onUpdate={onUpdate} />
      <CoverLetterCard app={app} onUpdate={onUpdate} />
    </div>
  );
}

function ReferralCard({ app, onUpdate }: { app: Application; onUpdate: (p: Partial<Application>) => void }) {
  const r = app.referral as Referral | null;
  const { run, busy, error } = useGenerate<Referral>("referral", app.id);
  const [ask, dialog] = useAsk();
  const [tab, setTab] = useState<"alumni" | "colleague" | "team" | "follow">("alumni");
  const company = app.company.replace(/\(.*?\)/g, "").trim();

  async function make() {
    if (r && (await ask({ title: "Rewrite referral asks?", body: "New messages replace the current ones. Uses AI credit.", confirm: "Rewrite" })) === null) return;
    const res = await run();
    if (res) onUpdate({ referral: res });
  }

  const searches = [
    { icon: Users, label: `Your connections at ${company}`, href: people(company, true), note: "1st and 2nd degree" },
    // LinkedIn finds more with the bare name: "Ideal Institute of Technology, Ghaziabad" -> "Ideal Institute of Technology"
    ...(r?.schools ?? []).map((s) => ({ icon: GraduationCap, label: `${s.split(",")[0].trim()} alumni at ${company}`, href: people(`${s.split(",")[0].trim()} ${company}`), note: "Same college" })),
    ...(r?.past_companies ?? []).map((c) => ({ icon: Briefcase, label: `Ex-${c.split(",")[0].trim()} at ${company}`, href: people(`${c.split(",")[0].trim()} ${company}`), note: "Worked where you did" })),
    ...(r?.teams ?? []).map((t) => ({ icon: Handshake, label: `${t} team at ${company}`, href: people(`${t} ${company}`), note: "Could refer you" })),
  ];
  const msgs = r
    ? { alumni: { label: "To an alum", text: r.ask_alumni }, colleague: { label: "To an ex-colleague", text: r.ask_ex_colleague }, team: { label: "To the team", text: r.ask_team_member }, follow: { label: "Follow-up", text: r.follow_up } }
    : null;

  return (
    <section className="card p-5 sm:p-6">
      {dialog}
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><Handshake size={18} /></span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[1.2rem] font-bold leading-tight">Get a referral</h3>
          <p className="text-[0.84rem] text-muted">A referral puts you at the top of the pile. Find who you know at {company}, then ask.</p>
        </div>
      </div>

      <div className="mt-4 space-y-2">
        {searches.map((s) => (
          <a key={s.label} href={s.href} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl border border-line px-3.5 py-2.5 transition hover:border-brand/40 hover:bg-brand-soft/40">
            <s.icon size={16} className="shrink-0 text-brand" />
            <span className="min-w-0 flex-1">
              <b className="block truncate text-[0.9rem] text-ink">{s.label}</b>
              <span className="block text-[0.76rem] text-muted">{s.note}</span>
            </span>
            <ArrowUpRight size={14} className="shrink-0 text-muted" />
          </a>
        ))}
        {!r && <p className="text-[0.8rem] text-muted">Press below to add searches for your own colleges and past companies, and to write the asks.</p>}
      </div>

      {msgs && (
        <div className="mt-5">
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(msgs) as (keyof typeof msgs)[]).map((k) => (
              <button key={k} onClick={() => setTab(k)} className={`rounded-full px-3 py-1.5 text-[0.82rem] font-semibold transition ${tab === k ? "bg-side text-cream" : "bg-line-2 text-ink hover:bg-brand-soft"}`}>{msgs[k].label}</button>
            ))}
          </div>
          <p className={`mt-3 whitespace-pre-wrap rounded-2xl bg-line-2/60 p-4 leading-relaxed transition ${busy ? "opacity-50" : ""}`}>{msgs[tab].text}</p>
          <div className="mt-2 flex items-center justify-between gap-3">
            <span className="text-[0.78rem] text-muted">Replace the [brackets] before sending.</span>
            <CopyButton text={msgs[tab].text} />
          </div>
        </div>
      )}

      <button className="btn btn-clay mt-4 h-11 w-full" onClick={make} disabled={busy}>
        {busy ? <Spinner /> : r ? <RotateCcw size={15} /> : <Sparkles size={15} />} {r ? "Rewrite referral asks" : "Find referrers and write asks"}
      </button>
      {error && <p className="mt-2 flex items-center gap-1.5 text-sm text-bad"><AlertCircle size={14} /> {error}</p>}
    </section>
  );
}

function CoverLetterCard({ app, onUpdate }: { app: Application; onUpdate: (p: Partial<Application>) => void }) {
  const c = app.cover_letter as CoverLetter | null;
  const { run, busy, error } = useGenerate<CoverLetter>("cover_letter", app.id);
  const [ask, dialog] = useAsk();
  const words = c ? c.letter.trim().split(/\s+/).length : 0;

  async function make() {
    if (c && (await ask({ title: "Rewrite cover letter?", body: "A new letter replaces this one. Uses AI credit.", confirm: "Rewrite" })) === null) return;
    const res = await run();
    if (res) onUpdate({ cover_letter: res });
  }

  return (
    <section className="card p-5 sm:p-6">
      {dialog}
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-clay-soft text-clay"><FileText size={18} /></span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[1.2rem] font-bold leading-tight">Cover letter</h3>
          <p className="text-[0.84rem] text-muted">For forms that ask for one, or to send with your resume by email.</p>
        </div>
        {c && <span className="shrink-0 text-[0.8rem] font-semibold tabular-nums text-muted">{words} words</span>}
      </div>

      {c ? (
        <div className={`mt-4 transition ${busy ? "opacity-50" : ""}`}>
          <div className="flex items-center gap-2 rounded-xl border border-line px-3.5 py-2.5">
            <span className="text-[0.78rem] font-semibold uppercase tracking-[0.1em] text-muted">Subject</span>
            <span className="min-w-0 flex-1 truncate text-[0.9rem] font-semibold text-ink">{c.subject}</span>
            <CopyButton text={c.subject} />
          </div>
          <p className="mt-3 whitespace-pre-wrap rounded-2xl bg-line-2/60 p-4 leading-relaxed">{c.letter}</p>
          <div className="mt-2 flex justify-end"><CopyButton text={c.letter} /></div>
        </div>
      ) : (
        <div className="mt-4 space-y-2.5 rounded-2xl border-[1.5px] border-dashed border-line p-4">
          {[100, 94, 88, 100, 72, 96, 60].map((w, i) => <span key={i} className="block h-2.5 rounded-full bg-line-2" style={{ width: `${w}%` }} />)}
          <p className="pt-1 text-[0.8rem] text-muted">Written from your resume and this job: why them, your strongest proof, your notice period.</p>
        </div>
      )}

      <button className="btn btn-clay mt-4 h-11 w-full" onClick={make} disabled={busy}>
        {busy ? <Spinner /> : c ? <RotateCcw size={15} /> : <Sparkles size={15} />} {c ? "Rewrite cover letter" : "Write cover letter"}
      </button>
      {error && <p className="mt-2 flex items-center gap-1.5 text-sm text-bad"><AlertCircle size={14} /> {error}</p>}
    </section>
  );
}

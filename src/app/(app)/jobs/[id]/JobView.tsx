"use client";

import { CompanyWordmark } from "@/components/CompanyWordmark";
import { JdText } from "@/components/JdText";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  Check,
  ChevronRight,
  ExternalLink,
  FileText,
  MapPin,
  MessageCircle,
  Pencil,
  Trash2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Application, Message, Session } from "@/lib/types";
import type { Analysis } from "@/lib/tasks";
import { FitRing } from "@/components/ui";
import { Modal, useAsk, SidePanel } from "@/components/client-ui";
import { ChatPanel } from "@/components/ChatPanel";
import { Overview, questionList } from "./Overview";
import { ResumeTab } from "./ResumeTab";
import { OutreachTab } from "./OutreachTab";
import { PracticeTab } from "./PracticeTab";
import { StageTracker } from "./StageTracker";
import { CompanyBriefPanel } from "./CompanyBrief";
import { stageDates } from "@/lib/stages";

const TABS = [
  { key: "overview", label: "Match" },
  { key: "resume", label: "Resume" },
  { key: "outreach", label: "Outreach" },
  { key: "practice", label: "Practice" },
] as const;
type Tab = (typeof TABS)[number]["key"];

const fmtDate = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "-");

export function JobView({
  app: initial,
  coachSessionId,
  coachMessages,
  interviews,
  initialTab,
  followDays,
}: {
  app: Application;
  coachSessionId: string;
  coachMessages: Message[];
  interviews: Session[];
  initialTab?: string;
  followDays?: number;
}) {
  const router = useRouter();
  const [app, setApp] = useState(initial);
  const [tab, setTabRaw] = useState<Tab>(TABS.some((t) => t.key === initialTab) && (initial.analysis || (initialTab === "outreach" && initial.outreach)) ? (initialTab as Tab) : "overview");
  const setTab = (t: Tab) => {
    setTabRaw(t);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const [coach, setCoach] = useState(false);
  const [editing, setEditing] = useState(false);
  const [showJd, setShowJd] = useState(false);
  const [showBrief, setShowBrief] = useState(false);
  const a = app.analysis as Analysis | null;
  const analysed = !!a;
  const patchLocal = (p: Partial<Application>) => setApp((x) => ({ ...x, ...p }));
  const [ask, dialog] = useAsk();

  async function update(patch: Partial<Application>) {
    patchLocal(patch);
    const db = createClient().from("applications");
    const { error } = await db.update(patch).eq("id", app.id);
    // before migration 012 there is no stage_dates column: keep the rest (status, applied date)
    if (error && "stage_dates" in patch && /stage_dates/i.test(error.message)) {
      const { stage_dates: _skip, ...rest } = patch;
      void _skip;
      await createClient().from("applications").update(rest).eq("id", app.id);
    }
  }

  async function remove() {
    const ok = await ask({ title: "Delete job", body: <>Delete <b>{app.role}</b> at <b>{app.company}</b>? Its resume, outreach and practice sessions go too. This can&apos;t be undone.</>, confirm: "Delete", danger: true });
    if (ok === null) return;
    await createClient().from("applications").delete().eq("id", app.id);
    router.push("/jobs");
  }

  const qs = questionList(a);
  const unanswered = qs.filter((q) => !app.fit_answers?.[q]?.trim()).length;
  const [askAt, setAskAt] = useState<number | null>(null);
  const fit = a ? a.fit_score * 10 : null;
  const chapters: { key: Tab; label: string; sub: string; done: boolean }[] = [
    { key: "overview", label: "Match", sub: !analysed ? "Not analysed yet" : unanswered ? `${unanswered} question${unanswered > 1 ? "s" : ""} open` : `${fit}% fit`, done: analysed && !unanswered },
    { key: "resume", label: "Resume", sub: app.tailored_resume ? "Tailored" : "Not tailored yet", done: !!app.tailored_resume },
    { key: "outreach", label: "Outreach", sub: app.outreach ? "Written" : "Not written yet", done: !!app.outreach },
    { key: "practice", label: "Practice", sub: `${interviews.length} round${interviews.length === 1 ? "" : "s"} done`, done: interviews.length > 0 },
  ];
  const facts = [
    ["Added", fmtDate(app.created_at)],
    ["Applied", stageDates(app).applied ? fmtDate(stageDates(app).applied!) : app.status === "saved" ? "Not yet" : "-"],
    ["Company type", app.company_type ?? "-"],
    ["Level", a?.seniority ?? "-"],
  ];

  return (
    <div className="space-y-5">
      {dialog}
      <Link href="/jobs" className="pill-nav h-8 px-3 text-[0.84rem]"><ChevronRight size={15} className="rotate-180" /> All jobs</Link>

      {/* ── Hero: three zones that use the full width ──
          left = who and what (logo, role, location, actions) · middle = the facts as tiles · right = the fit ring */}
      <section className="card overflow-hidden fade-up">
        <div className="grid items-stretch gap-5 p-5 sm:p-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_auto] lg:gap-7">
          {/* Who and what */}
          <div className="flex min-w-0 flex-col">
            <CompanyWordmark name={app.company} jobUrl={app.job_url} domain={app.company_domain} logo={app.company_logo} height={44} iconSize={44} nameClass="truncate text-[1.05rem] font-bold text-ink" />
            <h1 className="mt-3 text-[1.7rem] font-bold leading-[1.12] sm:text-[2rem]">{app.role}</h1>
            {app.location && <span className="mt-1.5 inline-flex items-center gap-1.5 text-[0.92rem] text-muted"><MapPin size={14} className="shrink-0" />{app.location}</span>}
            {a ? <FitStat fit={fit} prev={null} className="mt-4 sm:hidden" /> : null}
            <div className="mt-auto flex flex-wrap items-center gap-2 pt-5">
              {[
                { label: "Job description", icon: FileText, on: () => setShowJd(true) },
                { label: "Company", icon: Building2, on: () => setShowBrief(true) },
                { label: "Edit", icon: Pencil, on: () => setEditing(true) },
              ].map(({ label, icon: Icon, on }) => (
                <button key={label} onClick={on} className="btn btn-ghost h-9 px-3.5 text-[0.86rem]"><Icon size={14} /> {label}</button>
              ))}
              {app.job_url && <a href={app.job_url} target="_blank" rel="noreferrer" className="btn btn-ghost h-9 px-3.5 text-[0.86rem]">Listing <ExternalLink size={13} /></a>}
              {app.listing_closed_at && <span className="chip bg-bad-soft text-bad" data-tip={`Found closed on ${fmtDate(app.listing_closed_at)}`}>Listing closed</span>}
              <button onClick={remove} className="btn btn-danger-soft h-9 w-9 px-0" aria-label="Delete job" data-tip="Delete this job"><Trash2 size={15} /></button>
            </div>
          </div>

          {/* The facts, as tiles */}
          <dl className="grid grid-cols-2 content-center gap-2.5 lg:border-l lg:border-line lg:pl-7">
            {facts.map(([k, v], i) => (
              <div key={k} data-tone={i} className="tone-soft rounded-2xl bg-line-2 px-4 py-3">
                <dt className="text-[0.78rem] font-medium text-muted">{k}</dt>
                <dd className="mt-0.5 truncate text-[0.98rem] font-semibold text-ink" data-tip={v.length > 22 ? v : undefined}>{v}</dd>
              </div>
            ))}
          </dl>

          {/* Fit (a dashed placeholder until the job is analysed, so every header keeps the same shape) */}
          <div className="hidden place-items-center sm:grid lg:pl-2">
            {a ? (
              <FitStat fit={fit} size={112} prev={typeof a.prev_score === "number" && a.prev_score !== a.fit_score ? a.prev_score * 10 : null} />
            ) : (
              <div className="grid h-[112px] w-[112px] place-items-center rounded-full border-[3px] border-dashed border-line text-center text-[0.78rem] font-semibold leading-tight text-muted">Not<br />analysed</div>
            )}
          </div>
        </div>
      </section>

      <StageTracker app={app} onChange={update} onWrite={() => setTab("outreach")} followDays={followDays} />

      {/* ── Chapters ── */}
      <nav className="grid grid-cols-2 gap-3 md:grid-cols-4 fade-up">
        {chapters.map((c, i) => {
          const on = tab === c.key;
          return (
            <button
              key={c.key}
              onClick={() => setTab(c.key)}
              disabled={!analysed && c.key !== "overview" && !(c.key === "outreach" && app.outreach)}
              className={`flex items-center gap-3 rounded-[20px] border-[1.5px] px-4 py-3.5 text-left transition disabled:opacity-40 ${on ? "border-side bg-side text-cream" : "border-line bg-card hover:border-brand/40"}`}
            >
              <span data-tone={on || c.done ? undefined : i % 5} className={`tone-chip grid h-9 w-9 shrink-0 place-items-center rounded-full font-display text-[0.9rem] font-bold ${on ? "bg-cream text-side" : c.done ? "bg-brand text-cream" : "bg-line-2 text-muted"}`}>{c.done && !on ? <Check size={15} strokeWidth={3} /> : String(i + 1).padStart(2, "0")}</span>
              <span className="min-w-0">
                <span className="block font-display text-[1.1rem] font-bold leading-tight">{c.label}</span>
                <span className={`block truncate text-[0.8rem] ${on ? "text-cream/85" : "text-muted"}`}>{c.sub}</span>
              </span>
            </button>
          );
        })}
      </nav>

      <section className="min-w-0 pb-20 fade-up">
        {tab === "overview" && <Overview app={app} onUpdate={patchLocal} askAt={askAt} onAsk={setAskAt} onGo={(t) => setTab(t)} />}
        {tab === "resume" && <ResumeTab app={app} onUpdate={patchLocal} />}
        {tab === "outreach" && <OutreachTab app={app} onUpdate={patchLocal} />}
        {tab === "practice" && <PracticeTab app={app} interviews={interviews} />}
      </section>

      {/* Coach */}
      {/* Floating coach: a white card pill like the rest of the page, blue icon chip */}
      <button
        onClick={() => setCoach(true)}
        aria-label="Ask the coach"
        className="group fixed bottom-28 right-4 z-30 flex h-12 items-center gap-2.5 rounded-full border border-line bg-card p-1.5 shadow-[0_10px_30px_-12px_rgba(0,40,90,.35)] transition hover:border-brand/40 sm:right-6 sm:pr-5 lg:bottom-6"
      >
        <span className="grid h-9 w-9 place-items-center rounded-full bg-brand text-white transition group-hover:bg-side"><MessageCircle size={17} /></span>
        <span className="hidden text-left leading-tight sm:block">
          <span className="block text-[0.92rem] font-semibold text-ink">Ask the coach</span>
          <span className="block text-[0.74rem] text-muted">About this job</span>
        </span>
      </button>

      <Modal open={showBrief} onClose={() => setShowBrief(false)} title={`About ${app.company}`} width={960}>
        <CompanyBriefPanel app={app} onUpdate={patchLocal} />
      </Modal>

      <Modal open={showJd} onClose={() => setShowJd(false)} title="Job description" width={720}>
        <div className="thin-scroll max-h-[65vh] overflow-y-auto pr-2">{app.jd ? <JdText text={app.jd} /> : <p className="text-muted">No job description saved.</p>}</div>
      </Modal>

      <Modal open={editing} onClose={() => setEditing(false)} title="Job details" width={460}>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const v = (k: string) => String(fd.get(k) ?? "").trim();
            // "acme.com", "www.acme.com" or "https://acme.com/about" -> "acme.com" (shows the company's official wordmark)
            const site = v("company_domain").replace(/^https?:\/\//i, "").replace(/^www\./i, "").split(/[/?#\s]/)[0].toLowerCase();
            update({ company: v("company") || app.company, role: v("role") || app.role, location: v("location") || null, job_url: v("job_url") || null, company_domain: site.includes(".") ? site : null });
            setEditing(false);
          }}
        >
          <div><label className="label">Company</label><input name="company" className="field" defaultValue={app.company} required /></div>
          <div><label className="label">Role</label><input name="role" className="field" defaultValue={app.role} required /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Location</label><input name="location" className="field" defaultValue={app.location ?? ""} /></div>
            <div><label className="label">Job link</label><input name="job_url" className="field" defaultValue={app.job_url ?? ""} /></div>
          </div>
          <div>
            <label className="label">Company website <span className="font-normal text-muted">(shows their logo)</span></label>
            <input name="company_domain" className="field" defaultValue={app.company_domain ?? ""} placeholder="e.g. cult.fit" />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>Cancel</button>
            <button className="btn btn-primary">Save</button>
          </div>
        </form>
      </Modal>

      <SidePanel open={coach} onClose={() => setCoach(false)} title="Coach" sub={`Knows your resume and the ${app.company} job`} icon={<MessageCircle size={18} />}>
        <ChatPanel sessionId={coachSessionId} initialMessages={coachMessages} placeholder="Ask anything about this job..." suggestions={["How do I explain my biggest gap?", "What should I research first?", "Rewrite my summary for this role"]} />
      </SidePanel>
    </div>
  );
}

/** Fit as a number plus a bar (no dial). */
/** Job header score: a fit ring, coloured by match. Change since last score shows as a small badge. */
function FitStat({ fit, prev, size = 88, className = "" }: { fit: number | null; size?: number; prev: number | null; className?: string }) {
  if (fit == null) return <div className={`grid h-[88px] w-[88px] shrink-0 place-items-center rounded-full bg-line-2 text-[0.78rem] font-semibold text-muted ${className}`}>Reading</div>;
  return (
    <div className={`relative shrink-0 ${className}`}>
      <FitRing value={fit} size={size} stroke={size >= 100 ? 11 : 9} />
      {prev != null && prev !== fit && (
        <span className={`absolute -right-2 -top-1 rounded-full px-1.5 py-0.5 text-[0.7rem] font-bold text-white ring-2 ring-card ${fit > prev ? "bg-good" : "bg-bad"}`} data-tip={`was ${prev}%`}>{fit > prev ? "▲" : "▼"} {Math.abs(fit - prev)}</span>
      )}
    </div>
  );
}

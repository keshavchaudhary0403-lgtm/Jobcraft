"use client";

import { AlertCircle, ArrowUpRight, Building2, RotateCcw, Sparkles } from "lucide-react";
import type { Application } from "@/lib/types";
import type { CompanyBrief as Brief } from "@/lib/tasks";
import { Spinner, Working, useAsk } from "@/components/client-ui";
import { useGenerate } from "@/components/useGenerate";

/**
 * Company brief (in a modal from the job's header): what the company does, its stage and size, culture signals,
 * watch-outs and questions to ask - from the AI's knowledge, with links to check the latest news yourself.
 */
export function CompanyBriefPanel({ app, onUpdate }: { app: Application; onUpdate: (p: Partial<Application>) => void }) {
  const b = app.company_brief as (Brief & { made_at?: string }) | null;
  const { run, busy, error } = useGenerate<Brief>("company_brief", app.id);
  const [ask, dialog] = useAsk();
  const company = app.company.replace(/\(.*?\)/g, "").trim();
  const q = encodeURIComponent(company);
  const links = [
    { label: "Latest news", href: `https://news.google.com/search?q=${q}` },
    { label: "Reviews (AmbitionBox)", href: `https://www.google.com/search?q=${encodeURIComponent(`${company} ambitionbox reviews`)}` },
    { label: "Glassdoor", href: `https://www.google.com/search?q=${encodeURIComponent(`${company} glassdoor`)}` },
    { label: "LinkedIn page", href: `https://www.linkedin.com/search/results/companies/?keywords=${q}` },
    { label: "Funding (Tracxn)", href: `https://www.google.com/search?q=${encodeURIComponent(`${company} tracxn funding`)}` },
  ];

  async function make() {
    if (b && (await ask({ title: "Refresh the brief?", body: "A new brief replaces this one. Uses AI credit.", confirm: "Refresh" })) === null) return;
    const res = await run();
    if (res) onUpdate({ company_brief: { ...res, made_at: new Date().toISOString() } });
  }

  const block = (title: string, items: string[]) =>
    items.length ? (
      <div>
        <h4 className="text-[0.78rem] font-bold uppercase tracking-[0.12em] text-brand-ink">{title}</h4>
        <ul className="mt-1.5 list-disc space-y-1 pl-5 marker:text-faint">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
      </div>
    ) : null;

  return (
    <div className="thin-scroll max-h-[70vh] space-y-5 overflow-y-auto pr-1 leading-relaxed text-slate-700">
      {dialog}
      {busy && !b ? (
        <Working flat title={`Researching ${company}`} steps={["What they do and how they make money...", "Stage, size and recent moves...", "What to watch out for and ask..."]} />
      ) : b ? (
        <div className={`space-y-5 transition ${busy ? "opacity-50" : ""}`}>
          {b.confidence === "low" && <div className="flex gap-2 rounded-2xl bg-mustard-soft px-4 py-3 text-[0.88rem] text-mustard-ink"><AlertCircle size={16} className="mt-0.5 shrink-0" /> Not much is known about {company}. Check the links below before relying on this.</div>}
          <p className="text-[1.02rem] font-medium text-ink">{b.summary}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {[["What they do", b.what_they_do], ["How they make money", b.business_model], ["Stage", b.stage], ["Size", b.size]].map(([k, v]) => (
              <div key={k} className="rounded-2xl bg-line-2/70 px-4 py-3">
                <div className="text-[0.76rem] font-medium text-muted">{k}</div>
                <div className="mt-0.5 text-[0.92rem] font-semibold text-ink">{v}</div>
              </div>
            ))}
          </div>
          {block("Known for", b.known_for)}
          {block("Recent", b.recent)}
          {block("Working there", b.culture)}
          {block("Check before joining", b.watch_outs)}
          {block("Ask in your interviews", b.questions_to_ask)}
          {b.pay_note && <p className="rounded-2xl bg-brand-soft/60 px-4 py-3 text-[0.9rem]"><b className="text-ink">Pay:</b> {b.pay_note}</p>}
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-2xl bg-line-2/70 p-4">
          <Building2 size={20} className="mt-0.5 shrink-0 text-brand" />
          <p className="text-[0.92rem]">Get a one-page brief on {company}: what they do, how they make money, stage and size, what it&apos;s like to work there, what to check before joining, and sharp questions to ask.</p>
        </div>
      )}

      <div>
        <div className="text-[0.78rem] font-bold uppercase tracking-[0.12em] text-muted">Check the latest yourself</div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {links.map((l) => (
            <a key={l.label} href={l.href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full border border-line px-3 py-1.5 text-[0.82rem] font-semibold text-ink transition hover:border-brand/40 hover:text-brand">{l.label} <ArrowUpRight size={12} /></a>
          ))}
        </div>
        {b && <p className="mt-2 text-[0.76rem] text-muted">From the AI&apos;s general knowledge, which can be out of date{b.made_at ? ` · made ${new Date(b.made_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}` : ""}.</p>}
      </div>

      <button className="btn btn-clay h-11 w-full" onClick={make} disabled={busy}>
        {busy ? <Spinner /> : b ? <RotateCcw size={15} /> : <Sparkles size={15} />} {b ? "Refresh brief" : "Get company brief"}
      </button>
      {error && <p className="flex items-center gap-1.5 text-sm text-bad"><AlertCircle size={14} /> {error}</p>}
    </div>
  );
}

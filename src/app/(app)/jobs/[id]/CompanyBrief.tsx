"use client";

import { useState } from "react";
import { AlertCircle, ArrowUpRight, Building2, Calendar, Globe2, Landmark, MapPin, Minus, Newspaper, Plus, RotateCcw, ShieldAlert, Sparkles, Star, TrendingUp, Users } from "lucide-react";
import type { Application } from "@/lib/types";
import type { CompanyBrief as Brief } from "@/lib/tasks";
import { CopyButton, Spinner, Working, useAsk } from "@/components/client-ui";

type Saved = Brief & { made_at?: string; sources?: { url: string; title: string }[]; v?: number };

const VERDICT = {
  stability: { strong: ["Strong", "good"], steady: ["Steady", "ocean"], watch: ["Watch", "mustard"] },
  growth: { fast: ["Fast", "good"], steady: ["Steady", "ocean"], slow: ["Slow", "mustard"] },
  culture: { positive: ["Positive", "good"], mixed: ["Mixed", "mustard"], negative: ["Negative", "bad"], unknown: ["Unknown", "muted"] },
} as const;
const TONE: Record<string, string> = { good: "bg-good-soft text-good", ocean: "bg-ocean-soft text-ocean", mustard: "bg-clay-soft text-clay-ink", bad: "bg-bad-soft text-bad", muted: "bg-line-2 text-muted" };
const KIND: Record<string, string> = { funding: "bg-good", growth: "bg-ocean", product: "bg-brand", leadership: "bg-plum", layoffs: "bg-bad", legal: "bg-clay", other: "bg-faint" };
const SEV: Record<string, string> = { high: "bg-bad-soft text-bad", medium: "bg-clay-soft text-clay-ink", low: "bg-line-2 text-muted" };
const plColor = (s?: string | null) => (!s ? "text-muted" : /loss|-₹|−/i.test(s) ? "text-bad" : /profit/i.test(s) ? "text-good" : "text-ink");
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };

/**
 * Company brief, as insights: snapshot, verdict, money, funding and news timelines, culture and risks,
 * and what to say and ask in the interview - researched on the live web, with sources.
 */
export function CompanyBriefPanel({ app, onUpdate }: { app: Application; onUpdate: (p: Partial<Application>) => void }) {
  const b = app.company_brief as Saved | null;
  const fresh = !!b?.snapshot; // briefs made before research were plain text
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ask, dialog] = useAsk();
  const company = app.company.replace(/\(.*?\)/g, "").trim();
  const q = encodeURIComponent(company);

  async function make() {
    if (b && (await ask({ title: "Research again?", body: "A new brief replaces this one. It searches the web and uses AI credit.", confirm: "Research" })) === null) return;
    setBusy(true);
    setError("");
    const r = await fetch("/api/research/company", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ applicationId: app.id }) }).then((x) => x.json()).catch(() => ({ error: "Couldn't reach Jobcraft." }));
    setBusy(false);
    if (r.error) return setError(r.error);
    onUpdate({ company_brief: r.data });
  }

  const head = (icon: React.ReactNode, title: string) => <h4 className="mb-2.5 flex items-center gap-2 text-[0.78rem] font-bold uppercase tracking-[0.12em] text-brand-ink">{icon}{title}</h4>;
  const latest = b?.financials?.[0];

  return (
    <div className="thin-scroll max-h-[75vh] space-y-6 overflow-y-auto pr-1">
      {dialog}
      {busy && !fresh ? (
        <Working flat title={`Researching ${company} on the web`} steps={["Funding rounds and investors...", "Revenue, profit and headcount...", "News, ratings and leadership...", "Turning it into insights..."]} />
      ) : fresh && b ? (
        <div className={`space-y-6 transition ${busy ? "opacity-50" : ""}`}>
          {/* Snapshot */}
          <section>
            <p className="font-display text-[1.25rem] font-bold leading-snug text-ink">{b.one_liner}</p>
            <div className="mt-3 flex flex-wrap gap-2 text-[0.84rem]">
              {[
                [Calendar, b.snapshot.founded && `Founded ${b.snapshot.founded}`],
                [MapPin, b.snapshot.hq && `HQ ${b.snapshot.hq}`],
                [Users, b.snapshot.employees && (/\d\+?$/.test(b.snapshot.employees) ? `${b.snapshot.employees} people` : b.snapshot.employees)],
                [Globe2, b.snapshot.presence],
                [Building2, b.snapshot.ceo && `CEO ${b.snapshot.ceo}`],
              ].filter(([, v]) => v).map(([Icon, v]) => {
                const I = Icon as typeof Calendar;
                return <span key={String(v)} className="inline-flex items-center gap-1.5 rounded-full bg-line-2 px-3 py-1.5 font-semibold text-ink"><I size={13} className="text-brand" />{String(v)}</span>;
              })}
              {b.confidence === "low" && <span className="inline-flex items-center gap-1.5 rounded-full bg-clay-soft px-3 py-1.5 font-semibold text-clay-ink"><AlertCircle size={13} /> Little public info</span>}
            </div>
          </section>

          {/* Verdict */}
          <section>
            <div className="grid grid-cols-3 gap-2.5">
              {(["stability", "growth", "culture"] as const).map((k) => {
                const [label, tone] = (VERDICT[k] as Record<string, readonly [string, string]>)[b.verdict[k]] ?? ["-", "muted"];
                return (
                  <div key={k} className={`rounded-2xl px-4 py-3 ${TONE[tone]}`}>
                    <div className="text-[0.72rem] font-bold uppercase tracking-[0.1em] opacity-80">{k}</div>
                    <div className="mt-0.5 font-display text-[1.2rem] font-bold">{label}</div>
                  </div>
                );
              })}
            </div>
            <p className="mt-2.5 text-[0.92rem] text-slate-700">{b.verdict.summary}</p>
          </section>

          {/* Money */}
          <section>
            {head(<Landmark size={14} />, "Money")}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[
                ["Status", b.funding.status, "text-ink"],
                ["Total raised", b.funding.total_raised, "text-ink"],
                ["Valuation", b.funding.valuation, "text-ink"],
                [latest ? `Revenue ${latest.year}` : "Revenue", latest?.revenue, "text-ink"],
              ].map(([key, v, c]) => { const k = String(key ?? ""); return (
                <div key={k} className="rounded-2xl border border-line px-3.5 py-3">
                  <div className="text-[0.74rem] font-medium text-muted">{k}</div>
                  <div className={`mt-0.5 text-[0.98rem] font-bold leading-snug ${v ? c : "text-faint"}`}>{v || "Not public"}</div>
                  {k.startsWith("Revenue") && latest?.profit_loss && <div className={`text-[0.8rem] font-semibold ${plColor(latest.profit_loss)}`}>{latest.profit_loss}</div>}
                </div>
              ); })}
            </div>
            {b.funding.investors.length > 0 && (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[0.82rem]">
                <span className="text-muted">Investors</span>
                {b.funding.investors.map((x) => <span key={x} className="rounded-full bg-brand-soft px-2.5 py-1 font-semibold text-brand">{x}</span>)}
              </div>
            )}
          </section>

          {/* Funding + financials */}
          {(b.funding.rounds.length > 0 || b.financials.length > 0) && (
            <section className="grid gap-5 md:grid-cols-2">
              {b.funding.rounds.length > 0 && (
                <div>
                  {head(<TrendingUp size={14} />, "Funding rounds")}
                  <ol className="relative space-y-3 border-l-2 border-line pl-4">
                    {b.funding.rounds.map((r, i) => (
                      <li key={i} className="relative">
                        <span className="absolute -left-[22px] top-1.5 h-2.5 w-2.5 rounded-full bg-good ring-4 ring-card" />
                        <div className="text-[0.76rem] font-semibold text-muted">{r.date}</div>
                        <div className="text-[0.92rem] font-bold text-ink">{r.round}{r.amount ? <span className="text-good"> · {r.amount}</span> : null}</div>
                        {r.lead && <div className="text-[0.8rem] text-muted">Led by {r.lead}</div>}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              {b.financials.length > 0 && (
                <div>
                  {head(<Landmark size={14} />, "Financials")}
                  <div className="overflow-hidden rounded-2xl border border-line">
                    {b.financials.map((f) => (
                      <div key={f.year} className="grid grid-cols-[3.5rem_1fr_auto] items-center gap-3 border-b border-line px-3.5 py-2.5 last:border-0">
                        <span className="text-[0.82rem] font-bold text-muted">{f.year}</span>
                        <span className="text-[0.92rem] font-semibold text-ink">{f.revenue ?? "-"}</span>
                        <span className={`text-[0.84rem] font-semibold ${plColor(f.profit_loss)}`}>{f.profit_loss ?? ""}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Business */}
          <section>
            {head(<Building2 size={14} />, "The business")}
            <div className="grid gap-2.5 sm:grid-cols-3">
              {[["What they do", b.business.what_they_do], ["How they make money", b.business.how_they_make_money], ["Customers", b.business.customers]].map(([k, v]) => (
                <div key={k} className="rounded-2xl bg-line-2/70 px-3.5 py-3">
                  <div className="text-[0.74rem] font-medium text-muted">{k}</div>
                  <div className="mt-0.5 text-[0.88rem] font-semibold leading-snug text-ink">{v}</div>
                </div>
              ))}
            </div>
            {b.business.scale.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {b.business.scale.map((s) => <span key={s.label} className="rounded-xl border border-line px-3 py-1.5 text-[0.82rem]"><span className="text-muted">{s.label}:</span> <b className="text-ink">{s.value}</b></span>)}
              </div>
            )}
          </section>

          {/* News */}
          {b.news.length > 0 && (
            <section>
              {head(<Newspaper size={14} />, "Recent news")}
              <ul className="space-y-2">
                {b.news.map((n, i) => (
                  <li key={i} className="flex items-start gap-3 rounded-xl px-1 py-1">
                    <span className="w-[4.6rem] shrink-0 text-[0.78rem] font-semibold text-muted">{n.date}</span>
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${KIND[n.kind] ?? "bg-faint"}`} title={n.kind} />
                    <span className="min-w-0 flex-1 text-[0.9rem] text-ink">{n.headline}</span>
                    {n.url && <a href={n.url} target="_blank" rel="noreferrer" className="shrink-0 text-muted hover:text-brand" aria-label="Open the article"><ArrowUpRight size={14} /></a>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Culture, ratings, risks */}
          <section className="grid gap-5 md:grid-cols-2">
            <div>
              {head(<Star size={14} />, "Working there")}
              {b.ratings.length > 0 && (
                <div className="mb-2.5 flex flex-wrap gap-2">
                  {b.ratings.map((r) => (
                    <span key={r.source} className="rounded-xl bg-mustard-soft px-3 py-1.5 text-[0.84rem]" title={r.note ?? undefined}>
                      <b className="text-ink">{r.score}</b> <span className="text-muted">{r.source}</span>
                    </span>
                  ))}
                </div>
              )}
              <ul className="space-y-1.5">
                {b.culture.map((c, i) => (
                  <li key={i} className="flex items-start gap-2 text-[0.88rem]">
                    <span className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full ${c.tone === "positive" ? "bg-good-soft text-good" : c.tone === "negative" ? "bg-bad-soft text-bad" : "bg-line-2 text-muted"}`}>{c.tone === "negative" ? <Minus size={10} /> : <Plus size={10} />}</span>
                    <span className="text-slate-700">{c.signal}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              {head(<ShieldAlert size={14} />, "Check before joining")}
              {b.risks.length ? (
                <ul className="space-y-1.5">
                  {b.risks.map((r, i) => (
                    <li key={i} className="flex items-start gap-2 text-[0.88rem]">
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[0.7rem] font-bold uppercase ${SEV[r.severity]}`}>{r.severity}</span>
                      <span className="text-slate-700">{r.text}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-[0.88rem] text-muted">No red flags found.</p>}
            </div>
          </section>

          {/* People */}
          {(b.leadership.length > 0 || b.competitors.length > 0) && (
            <section className="grid gap-5 md:grid-cols-2">
              {b.leadership.length > 0 && (
                <div>
                  {head(<Users size={14} />, "Leadership")}
                  <div className="flex flex-wrap gap-1.5">{b.leadership.map((p) => <span key={p.name} className="rounded-full bg-line-2 px-3 py-1.5 text-[0.82rem]"><b className="text-ink">{p.name}</b> <span className="text-muted">{p.title}</span></span>)}</div>
                </div>
              )}
              {b.competitors.length > 0 && (
                <div>
                  {head(<TrendingUp size={14} />, "Competes with")}
                  <div className="flex flex-wrap gap-1.5">{b.competitors.map((c) => <span key={c} className="rounded-full border border-line px-3 py-1.5 text-[0.82rem] font-semibold text-ink">{c}</span>)}</div>
                </div>
              )}
            </section>
          )}

          {/* Interview */}
          <section className="rounded-[22px] bg-side p-5 text-white">
            <div className="text-[0.78rem] font-bold uppercase tracking-[0.12em] text-white/75">For your interview</div>
            <p className="mt-1.5 text-[0.98rem] font-semibold leading-snug">{b.why_this_role}</p>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div>
                <div className="mb-1.5 text-[0.8rem] font-semibold text-white/80">Show you know them</div>
                <ul className="space-y-1.5 text-[0.88rem]">{b.talking_points.map((t, i) => <li key={i} className="flex gap-2"><span className="text-clay">●</span>{t}</li>)}</ul>
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[0.8rem] font-semibold text-white/80">Ask them <CopyButton text={b.questions_to_ask.join("\n")} label="Copy" className="!h-7 !bg-white/10 !text-white" /></div>
                <ul className="space-y-1.5 text-[0.88rem]">{b.questions_to_ask.map((t, i) => <li key={i} className="flex gap-2"><span className="text-clay">?</span>{t}</li>)}</ul>
              </div>
            </div>
            {b.pay_note && <p className="mt-4 rounded-xl bg-white/10 px-3.5 py-2.5 text-[0.86rem]"><b>Pay:</b> {b.pay_note}</p>}
          </section>

          {/* Sources */}
          {!!b.sources?.length && (
            <details className="group">
              <summary className="cursor-pointer text-[0.82rem] font-semibold text-muted hover:text-brand">Sources ({b.sources.length})</summary>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {b.sources.map((s) => <a key={s.url} href={s.url} target="_blank" rel="noreferrer" title={s.title} className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-[0.76rem] text-muted hover:border-brand/40 hover:text-brand">{host(s.url)} <ArrowUpRight size={11} /></a>)}
              </div>
            </details>
          )}
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-2xl bg-line-2/70 p-4">
          <Building2 size={20} className="mt-0.5 shrink-0 text-brand" />
          <p className="text-[0.92rem] text-slate-700">
            {b ? "This brief was made before Jobcraft could research the web. " : ""}
            Research {company} on the web: funding rounds and investors, revenue and profit, headcount, recent news, employee ratings, leadership and competitors - plus what to say and ask in your interview.
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-4 text-[0.8rem]">
        <span className="mr-1 font-semibold text-muted">Check yourself</span>
        {[["News", `https://news.google.com/search?q=${q}`], ["AmbitionBox", `https://www.google.com/search?q=${encodeURIComponent(`${company} ambitionbox`)}`], ["Tracxn", `https://www.google.com/search?q=${encodeURIComponent(`${company} tracxn`)}`], ["LinkedIn", `https://www.linkedin.com/search/results/companies/?keywords=${q}`]].map(([l, h]) => (
          <a key={l} href={h} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 font-semibold text-ink hover:border-brand/40 hover:text-brand">{l} <ArrowUpRight size={11} /></a>
        ))}
        {fresh && b?.made_at && <span className="ml-auto text-muted" suppressHydrationWarning>Researched {new Date(b.made_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span>}
      </div>

      <button className="btn btn-clay h-11 w-full" onClick={make} disabled={busy}>
        {busy ? <Spinner /> : fresh ? <RotateCcw size={15} /> : <Sparkles size={15} />} {busy ? "Researching (about a minute)..." : fresh ? "Research again" : "Research this company"}
      </button>
      {error && <p className="flex items-center gap-1.5 text-sm text-bad"><AlertCircle size={14} /> {error}</p>}
    </div>
  );
}

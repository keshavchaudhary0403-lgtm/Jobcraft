"use client";

import { useState } from "react";
import Link from "next/link";
import { BellRing, Check, PenLine } from "lucide-react";
import { CompanyWordmark } from "./CompanyWordmark";
import { FollowDaysPicker } from "./FollowDaysPicker";

type Due = { id: string; company: string; role: string; days: number; job_url: string | null; company_domain?: string | null; company_logo?: string | null };

/** Home: applications with no reply after a week - nudge to follow up (Outreach writes the note). */
export function FollowUps({ jobs, after }: { jobs: Due[]; /** the user's reminder setting, days */ after: number }) {
  const [list, setList] = useState(jobs);
  const [busy, setBusy] = useState<string | null>(null);
  if (!list.length) return null;

  async function sent(id: string) {
    setBusy(id);
    const r = await fetch("/api/jobs/followups", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
    setBusy(null);
    if (r?.ok) setList((l) => l.filter((j) => j.id !== id));
  }

  return (
    <section className="card fade-up p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-clay-soft text-clay"><BellRing size={17} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[1.2rem] font-bold leading-tight">Follow-ups due <span className="ml-1 text-clay">{list.length}</span></h2>
          <p className="text-[0.84rem] text-muted">No reply {after}+ days after applying - a short note to the hiring team helps.</p>
        </div>
        <FollowDaysPicker value={after} />
      </div>
      <ul className="mt-4 divide-y divide-line">
        {list.slice(0, 5).map((j) => (
          <li key={j.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
            <span className="w-[150px] shrink-0"><CompanyWordmark name={j.company} jobUrl={j.job_url} domain={j.company_domain} logo={j.company_logo} height={22} iconSize={28} nameClass="truncate text-[0.9rem] font-bold text-ink" /></span>
            <Link href={`/jobs/${j.id}`} className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-ink hover:text-brand">{j.role}</span>
              <span className="block text-[0.8rem] text-muted">Applied {j.days} days ago</span>
            </Link>
            <span className="flex shrink-0 items-center gap-2">
              <Link href={`/jobs/${j.id}?tab=outreach`} className="btn btn-clay btn-sm"><PenLine size={14} /> Write follow-up</Link>
              <button disabled={busy === j.id} onClick={() => sent(j.id)} className="btn btn-ghost btn-sm" data-tip="I've followed up - remind me again in a week"><Check size={14} /> Sent</button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

"use client";

import { useState } from "react";
import { ClipboardCheck, MessageSquareText, Plus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { ApplyInfo, SavedAnswer } from "@/lib/types";
import { FollowDaysPicker } from "@/components/FollowDaysPicker";
import { followDaysOf } from "@/lib/followups";

const FIELDS: { key: keyof ApplyInfo; label: string; placeholder: string }[] = [
  { key: "notice_period", label: "Notice period", placeholder: "e.g. 60 days (negotiable)" },
  { key: "expected_ctc", label: "Expected CTC", placeholder: "e.g. 32 LPA" },
  { key: "relocate", label: "Open to relocate?", placeholder: "e.g. Yes - Bengaluru, Mumbai" },
  { key: "portfolio_url", label: "Portfolio / website", placeholder: "https://" },
  { key: "github_url", label: "GitHub", placeholder: "https://github.com/..." },
  { key: "work_authorization", label: "Work authorization", placeholder: "e.g. Indian citizen, no sponsorship needed" },
];

/**
 * Profile: what the extension's Autofill types into application forms, beyond name / email / phone / city /
 * current CTC / LinkedIn (those come from the profile above) - plus saved answers to questions that repeat.
 */
export function ApplyDetails({ userId, info: initialInfo, answers: initialAnswers }: { userId: string; info: ApplyInfo; answers: SavedAnswer[] }) {
  const [info, setInfo] = useState<ApplyInfo>(initialInfo);
  const [answers, setAnswers] = useState<SavedAnswer[]>(initialAnswers);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const dirty = FIELDS.some((f) => (info[f.key] ?? "") !== (initialInfo[f.key] ?? "")) || JSON.stringify(answers) !== JSON.stringify(initialAnswers);

  async function save() {
    setState("saving");
    const clean = answers.map((a) => ({ q: a.q.trim(), a: a.a.trim() })).filter((a) => a.q && a.a);
    const db = createClient();
    // keep settings saved elsewhere (e.g. the follow-up reminder) - only this form's fields change
    const { data: cur } = await db.from("profiles").select("apply_info").eq("id", userId).single();
    const mine = Object.fromEntries(FIELDS.map((f) => [f.key, info[f.key] ?? ""]));
    const { error } = await db.from("profiles").update({ apply_info: { ...(cur?.apply_info ?? {}), ...mine }, saved_answers: clean }).eq("id", userId);
    setState(error ? "error" : "saved");
    if (!error) setAnswers(clean);
  }

  return (
    <section className="card p-5 sm:p-6">
      <div className="mb-4 flex items-start gap-3">
        <span data-tone={2} className="tone-chip grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-line-2"><ClipboardCheck size={16} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[1.15rem] font-bold leading-tight">Application autofill</h2>
          <div className="mt-0.5 text-[0.85rem] text-muted">The Jobcraft extension fills these into application forms (Greenhouse, Lever, Ashby, Workday and more). You check the form and submit it yourself.</div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {FIELDS.map((f) => (
          <label key={f.key} className="block">
            <span className="label">{f.label}</span>
            <input className="field" value={info[f.key] ?? ""} placeholder={f.placeholder} onChange={(e) => { setInfo({ ...info, [f.key]: e.target.value }); setState("idle"); }} />
          </label>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-line-2/70 px-4 py-3">
        <span className="text-[0.88rem] font-semibold text-ink">Follow-up reminder</span>
        <span className="text-[0.82rem] text-muted">after you apply and hear nothing back</span>
        <FollowDaysPicker value={followDaysOf({ apply_info: initialInfo })} className="ml-auto" />
      </div>
      <p className="mt-2 text-[0.8rem] text-muted">Name, email, phone, city, current title, experience, current CTC and LinkedIn come from your profile above. Work authorization stays unanswered on forms until you fill it here. Gender, caste, disability and similar questions are never filled.</p>

      <div className="mt-6 flex items-center gap-2">
        <MessageSquareText size={16} className="text-brand" />
        <h3 className="font-bold">Saved answers</h3>
        <span className="text-[0.82rem] text-muted">· reused when a form asks the same question</span>
      </div>
      <div className="mt-3 space-y-3">
        {answers.map((a, i) => (
          <div key={i} className="rounded-2xl border border-line p-3">
            <div className="flex items-center gap-2">
              <input className="field flex-1 font-semibold" value={a.q} placeholder="Question, e.g. Why do you want to join us?" onChange={(e) => { setAnswers(answers.map((x, j) => (j === i ? { ...x, q: e.target.value } : x))); setState("idle"); }} />
              <button type="button" onClick={() => { setAnswers(answers.filter((_, j) => j !== i)); setState("idle"); }} className="btn btn-danger-soft h-10 w-10 shrink-0 px-0" aria-label="Remove answer"><Trash2 size={15} /></button>
            </div>
            <textarea className="field mt-2" rows={3} value={a.a} placeholder="Your answer" onChange={(e) => { setAnswers(answers.map((x, j) => (j === i ? { ...x, a: e.target.value } : x))); setState("idle"); }} />
          </div>
        ))}
        {!answers.length && <p className="text-[0.86rem] text-muted">None yet. Add your go-to answers here - or type them on an application form and press &quot;Save answers&quot; in the extension.</p>}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={() => setAnswers([...answers, { q: "", a: "" }])} className="btn btn-ghost h-10 px-4 text-[0.88rem]"><Plus size={15} /> Add answer</button>
        <span className="flex items-center gap-3">
          {state === "saved" && <span className="text-[0.86rem] font-semibold text-good">Saved</span>}
          {state === "error" && <span className="text-[0.86rem] font-semibold text-bad">Couldn&apos;t save - run migration 013 in Supabase.</span>}
          <button type="button" disabled={!dirty || state === "saving"} onClick={save} className="btn btn-clay h-10 px-5">{state === "saving" ? "Saving..." : "Save"}</button>
        </span>
      </div>
    </section>
  );
}

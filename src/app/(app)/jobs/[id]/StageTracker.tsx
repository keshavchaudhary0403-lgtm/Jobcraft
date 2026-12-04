"use client";

import { Fragment, useState } from "react";
import { BellRing, Check, RotateCcw } from "lucide-react";
import { followUp, todayIST } from "@/lib/followups";
import type { Application, Status } from "@/lib/types";
import { STATUS_META } from "@/components/ui";
import { Modal } from "@/components/client-ui";
import { ENDINGS, PATH, moveTo, reached, stageDates, today } from "@/lib/stages";

const fmt = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");
const LABEL: Record<Status, string> = { saved: "Saved", applied: "Applied", interviewing: "Interviewing", offer: "Offer", rejected: "Rejected", withdrawn: "Withdrawn" };
const ASK: Record<Status, string> = { saved: "Saved", applied: "Applied on", interviewing: "First interview on", offer: "Offer received on", rejected: "Rejected on", withdrawn: "Withdrawn on" };

type Dialog = { stage: Status; mode: "move" | "edit"; date: string } | null;

/**
 * Where this job stands: Saved → Applied → Interviewing → Offer, or ended (Rejected / Withdrawn).
 * Every stage after Saved carries the date the user gives when moving the job there, and it can be corrected.
 */
export function StageTracker({ app, onChange, onWrite, followDays }: { app: Application; onChange: (patch: Partial<Application>) => Promise<void>; /** open Outreach to write the follow-up */ onWrite?: () => void; /** the user's follow-up setting (days) */ followDays?: number }) {
  const [day] = useState(todayIST);
  const fu = followUp(app, day, followDays);
  const dates = stageDates(app);
  const at = reached(app);
  const ended = (ENDINGS as readonly string[]).includes(app.status);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);

  const open = (stage: Status) => {
    const has = stage === "saved" ? true : !!dates[stage as Exclude<Status, "saved">];
    const isPast = (PATH as readonly string[]).includes(stage) ? PATH.indexOf(stage as (typeof PATH)[number]) <= at : app.status === stage;
    setDialog({ stage, mode: has && isPast ? "edit" : "move", date: (stage !== "saved" && dates[stage as Exclude<Status, "saved">]) || today() });
  };

  async function save(patch: Partial<Application>) {
    setBusy(true);
    await onChange(patch);
    setBusy(false);
    setDialog(null);
  }
  const move = (to: Status, date = today()) => save(moveTo(app, to, date));
  const editDate = (stage: Status, date: string) => {
    if (stage === "saved") return setDialog(null);
    const d = { ...dates, [stage]: date };
    return save({ stage_dates: d, applied_on: d.applied ?? null });
  };

  const d = dialog;
  const dIndex = d && (PATH as readonly string[]).includes(d.stage) ? PATH.indexOf(d.stage as (typeof PATH)[number]) : -1;

  return (
    <>
    {/* One thin row: the steps with their dates, and the two ways a job can end on the right. */}
    <section className="card fade-up flex flex-wrap items-center gap-x-5 gap-y-3 px-5 py-3 sm:px-6">
      <ol className={`flex min-w-0 flex-1 items-center gap-3 ${ended ? "opacity-60" : ""}`}>
        {PATH.map((s, i) => {
          const done = i <= at;
          const current = !ended && i === at;
          const next = !ended && i === at + 1;
          const date = s === "saved" ? app.created_at : dates[s];
          return (
            <Fragment key={s}>
              {i > 0 && <span className={`h-[2px] min-w-4 flex-1 rounded-full ${done ? "bg-brand" : "bg-line"}`} />}
              <li className="flex shrink-0 items-center gap-2">
                <button
                  onClick={() => open(s)}
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 text-[0.74rem] font-bold transition ${
                    done ? "border-brand bg-brand text-cream" : next ? "border-brand bg-card text-brand hover:bg-brand-soft" : "border-line bg-card text-faint hover:border-brand/40"
                  } ${current ? "ring-[3px] ring-brand-soft" : ""}`}
                  aria-label={done ? `${LABEL[s]} - change date` : `Mark as ${LABEL[s]}`}
                >
                  {done ? <Check size={13} strokeWidth={3} /> : i + 1}
                </button>
                <span className="leading-tight">
                  <span className={`block text-[0.88rem] font-bold ${done || next ? "text-ink" : "text-muted"}`}>{LABEL[s]}</span>
                  {done && date ? (
                    <button onClick={() => open(s)} className="block text-[0.76rem] text-muted hover:text-brand" suppressHydrationWarning>{fmt(date)}</button>
                  ) : next ? (
                    <button onClick={() => open(s)} className="block text-[0.76rem] font-semibold text-clay hover:underline">Mark {LABEL[s].toLowerCase()}</button>
                  ) : null}
                </span>
              </li>
            </Fragment>
          );
        })}
      </ol>
      {ended ? (
        <div className="flex items-center gap-1.5">
          <button onClick={() => open(app.status)} className={`chip ${STATUS_META[app.status].cls}`} data-tip="Change date"><span className={`h-1.5 w-1.5 rounded-full ${STATUS_META[app.status].dot}`} />{LABEL[app.status]}{dates[app.status as "rejected" | "withdrawn"] ? ` · ${fmt(dates[app.status as "rejected" | "withdrawn"])}` : ""}</button>
          <button disabled={busy} onClick={() => move(PATH[at], at ? dates[PATH[at] as "applied"] || today() : today())} className="btn btn-ghost h-8 px-3 text-[0.8rem]"><RotateCcw size={13} /> Reopen</button>
        </div>
      ) : (
        <div className="flex items-center gap-1.5">
          {fu.due && (
            <span className="mr-1 flex items-center gap-1.5 rounded-full bg-clay-soft py-1 pl-3 pr-1 text-[0.8rem] font-semibold text-clay-ink" data-tip={`No reply ${fu.days} days after applying`}>
              <BellRing size={13} /> Follow-up due
              {onWrite && <button onClick={onWrite} className="rounded-full bg-clay px-2.5 py-0.5 text-white hover:bg-clay-ink">Write</button>}
              <button disabled={busy} onClick={() => save({ stage_dates: { ...dates, followed_up: day } })} className="rounded-full bg-card px-2.5 py-0.5 text-clay-ink hover:bg-white" data-tip="I've followed up - remind me again in a week">Sent</button>
            </span>
          )}
          {ENDINGS.map((e) => (
            <button key={e} onClick={() => open(e)} className="btn btn-ghost h-8 px-3 text-[0.8rem] text-muted">{LABEL[e]}</button>
          ))}
        </div>
      )}
    </section>

      {/* outside the section: its animation would otherwise trap the dialog inside the card */}
      <Modal open={!!d} onClose={() => setDialog(null)} title={d ? (d.stage === "saved" ? "Saved" : d.mode === "edit" ? `${LABEL[d.stage]} date` : `Mark as ${LABEL[d.stage].toLowerCase()}`) : ""} width={420}>
        {d && (
          <form
            className="space-y-4 p-6"
            onSubmit={(e) => {
              e.preventDefault();
              if (d.stage === "saved") { if (app.status === "saved") setDialog(null); else move("saved"); }
              else if (d.mode === "edit") editDate(d.stage, d.date);
              else move(d.stage, d.date);
            }}
          >
            {d.stage === "saved" ? (
              app.status === "saved"
                ? <p className="text-[0.92rem] text-muted">You added this job on <b className="text-ink">{fmt(app.created_at)}</b>. Mark it applied once you send your application.</p>
                : <p className="text-[0.92rem] text-muted">Move this job back to <b className="text-ink">Saved</b>? The dates of the later steps are cleared.</p>
            ) : (
              <label className="block">
                <span className="mb-1.5 block text-[0.86rem] font-semibold text-ink">{ASK[d.stage]}</span>
                <input type="date" required max={today()} value={d.date} onChange={(e) => setDialog({ ...d, date: e.target.value })} className="field" />
              </label>
            )}
            {d.mode === "move" && dIndex > at + 1 && !ended && (
              <p className="text-[0.84rem] text-muted">Steps in between are marked done without a date - you can add them later.</p>
            )}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {/* An earlier step the job already passed: it can also go back there. */}
              {d.mode === "edit" && dIndex >= 0 && (dIndex < at || ended) && d.stage !== "saved" && (
                <button type="button" disabled={busy} onClick={() => move(d.stage, d.date)} className="btn btn-ghost h-10 px-4 text-[0.88rem]">Move back here</button>
              )}
              <button type="button" onClick={() => setDialog(null)} className="btn btn-ghost h-10 px-4 text-[0.88rem]">{d.stage === "saved" && app.status === "saved" ? "Close" : "Cancel"}</button>
              {!(d.stage === "saved" && app.status === "saved") && (
                <button type="submit" disabled={busy} className="btn btn-clay h-10 px-5 text-[0.88rem]">
                  {d.stage === "saved" ? "Move to Saved" : d.mode === "edit" ? "Save date" : `Mark ${LABEL[d.stage].toLowerCase()}`}
                </button>
              )}
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}

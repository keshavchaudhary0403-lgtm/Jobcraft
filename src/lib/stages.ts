import type { Application, Status } from "./types";

/** The path a job moves along, and the two ways it can end early. */
export const PATH = ["saved", "applied", "interviewing", "offer"] as const;
export const ENDINGS = ["rejected", "withdrawn"] as const;
type Dated = Exclude<Status, "saved">;
export type StageDates = Partial<Record<Dated, string>> & { followed_up?: string };

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Dates the user set for each stage; older jobs only have applied_on. */
export function stageDates(a: Pick<Application, "status" | "applied_on"> & { stage_dates?: StageDates | null }): StageDates {
  const d: StageDates = { ...(a.stage_dates ?? {}) };
  if (!d.applied && a.applied_on && a.status !== "saved") d.applied = a.applied_on;
  return d;
}

/** How far along the path a job got (an ended job keeps the furthest stage it reached). */
export function reached(a: Pick<Application, "status" | "applied_on"> & { stage_dates?: StageDates | null }): number {
  if ((PATH as readonly string[]).includes(a.status)) return PATH.indexOf(a.status as (typeof PATH)[number]);
  const d = stageDates(a);
  return d.offer ? 3 : d.interviewing ? 2 : d.applied ? 1 : 0;
}

/**
 * The change for moving a job to `to` on `date`:
 * - forward: that stage gets its date (stages skipped on the way are left without one);
 * - back: the later stages lose their dates (Saved clears the applied date);
 * - an ending (rejected / withdrawn) keeps the path's dates and adds its own; reopening removes it.
 */
export function moveTo(a: Application & { stage_dates?: StageDates | null }, to: Status, date: string) {
  const d = stageDates(a);
  for (const e of ENDINGS) if (e !== to) delete d[e];
  if ((PATH as readonly string[]).includes(to)) {
    const i = PATH.indexOf(to as (typeof PATH)[number]);
    PATH.slice(i + 1).forEach((s) => s !== "saved" && delete d[s as Dated]);
    if (to !== "saved") d[to as Dated] = date;
    else { delete d.applied; delete d.followed_up; }
  } else {
    d[to as Dated] = date;
  }
  return { status: to, stage_dates: d, applied_on: d.applied ?? null };
}

import type { Application } from "./types";
import { stageDates } from "./stages";

/** Days after applying (or after the last follow-up) before Jobcraft suggests a follow-up. */
export const FOLLOW_DAYS = 7;

const days = (from: string, today: string) => Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / 864e5);

/**
 * A follow-up is due when the job is still at "Applied" (no reply yet) and a week has passed
 * since applying, or since the last follow-up the user marked as sent.
 */
export function followUp(a: Application, today: string): { due: boolean; days: number } {
  if (a.status !== "applied") return { due: false, days: 0 };
  const d = stageDates(a);
  const since = d.followed_up && d.applied && d.followed_up > d.applied ? d.followed_up : d.applied;
  if (!since) return { due: false, days: 0 };
  const n = days(since, today);
  return { due: n >= FOLLOW_DAYS, days: days(d.applied!, today) };
}

/** Today's date in India (yyyy-mm-dd). */
export const todayIST = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);

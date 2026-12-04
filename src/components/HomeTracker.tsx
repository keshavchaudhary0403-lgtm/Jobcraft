import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { JobSankey } from "./JobSankey";
import type { Application } from "@/lib/types";
import { stageDates } from "@/lib/stages";

const DAY = 864e5;

/** Monday (IST) of the week a yyyy-mm-dd date falls in, as yyyy-mm-dd. */
function weekOf(day: string) {
  const d = new Date(`${day}T00:00:00Z`);
  const back = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - back * DAY).toISOString().slice(0, 10);
}

/**
 * Home: where every job went (a flow chart from Added to Offer, and where each one stopped),
 * and how many applications went out each week for the last 8 weeks.
 */
export function HomeTracker({ jobs, today }: { jobs: Application[]; /** yyyy-mm-dd, India time */ today: string }) {
  // Applications per week (Monday to Sunday), the last 8 weeks, this week last.
  const thisWeek = weekOf(today);
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const key = new Date(new Date(`${thisWeek}T00:00:00Z`).getTime() - (7 - i) * 7 * DAY).toISOString().slice(0, 10);
    return { key, label: new Date(`${key}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }), n: 0 };
  });
  for (const a of jobs) {
    const d = stageDates(a).applied;
    const w = d && weeks.find((x) => x.key === weekOf(d.slice(0, 10)));
    if (w) w.n++;
  }
  const top = Math.max(1, ...weeks.map((w) => w.n));
  const sent = weeks.reduce((t, w) => t + w.n, 0);

  return (
    <section className="card fade-up grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:gap-8">
      {/* Pipeline */}
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[1.25rem] font-bold leading-none">Application tracker</h2>
          <Link href="/jobs" className="pill-nav h-8 px-3 text-[0.82rem]">All jobs <ArrowRight size={14} /></Link>
        </div>
        <div className="mt-4">
          <JobSankey jobs={jobs} />
        </div>
      </div>

      {/* Applied per week */}
      <div className="min-w-0 lg:border-l lg:border-line lg:pl-8">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-[0.95rem] font-bold">Applied per week</h3>
          <span className="text-[0.8rem] text-muted"><b className="text-ink">{sent}</b> in 8 weeks</span>
        </div>
        <div className="mt-4 flex h-[110px] items-end gap-2">
          {weeks.map((w) => {
            const now = w.key === thisWeek;
            return (
              <div key={w.key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" data-tip={`Week of ${w.label}: ${w.n} applied`}>
                <span className="text-[0.72rem] font-semibold tabular-nums text-muted">{w.n || ""}</span>
                <span className={`w-full max-w-[34px] rounded-t-md ${now ? "bg-clay" : w.n ? "bg-brand" : "bg-line-2"}`} style={{ height: `${w.n ? Math.max(8, (w.n / top) * 80) : 4}px` }} />
              </div>
            );
          })}
        </div>
        <div className="mt-1.5 flex gap-2">
          {weeks.map((w, i) => (
            <span key={w.key} className={`min-w-0 flex-1 text-center text-[0.68rem] ${w.key === thisWeek ? "font-semibold text-clay" : "text-faint"}`}>{w.key === thisWeek ? "Now" : i % 2 === 1 ? w.label : ""}</span>
          ))}
        </div>
      </div>
    </section>
  );
}

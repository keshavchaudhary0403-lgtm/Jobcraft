"use client";

import { useState } from "react";

const rupees = (n: number) => `₹${n < 10 ? n.toFixed(2) : Math.round(n).toLocaleString("en-IN")}`;

/** Spend charts shared by the admin panel and each person's AI usage page. */
export function DailyBars({ days, height = "19rem" }: { days: { d: number; key: string; v: number; future: boolean }[]; height?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...days.map((x) => x.v), 0);
  const top = max > 0 ? niceCeil(max) : 1;
  const ticks = [top, top / 2, 0];
  const h = hover != null ? days[hover] : null;
  return (
    <div>
      <div className="mb-3 flex h-6 items-baseline gap-2 text-[0.9rem]">
        {h ? (
          <>
            <span className="font-semibold tabular-nums">{rupees(h.v)}</span>
            <span className="text-muted">on {new Date(h.key + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })}{h.future ? " (upcoming)" : ""}</span>
          </>
        ) : (
          <span className="text-muted">Hover a day to see its spend</span>
        )}
      </div>
      <div className="flex gap-2">
        <div className="flex w-11 shrink-0 flex-col justify-between text-right text-[0.78rem] tabular-nums text-faint" style={{ height }}>
          {ticks.map((t) => <span key={t} className="-translate-y-1/2 first:translate-y-0 last:translate-y-0">{rupees(t)}</span>)}
        </div>
        <div className="relative flex-1" style={{ height }}>
          {ticks.map((t, i) => (
            <div key={t} className="pointer-events-none absolute inset-x-0 border-t border-dashed border-line" style={{ top: `${(i / (ticks.length - 1)) * 100}%` }} />
          ))}
          <div className="absolute inset-0 flex items-end gap-[2px]" onMouseLeave={() => setHover(null)}>
            {days.map((x, i) => (
              <div key={x.key} className="flex h-full flex-1 items-end" onMouseEnter={() => setHover(i)}>
                <div
                  className={`w-full rounded-t-[4px] transition-all duration-500 ${x.future ? "bg-transparent" : hover === i ? "bg-brand-ink" : "bg-brand"}`}
                  style={{ height: x.v > 0 ? `${Math.max(2, (x.v / top) * 100)}%` : x.future ? "0%" : "2px", opacity: x.v > 0 || x.future ? 1 : 0.25 }}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="ml-[52px] mt-1.5 flex justify-between text-[0.78rem] tabular-nums text-faint">
        {[1, 8, 15, 22, days.length].map((d) => <span key={d}>{d}</span>)}
      </div>
    </div>
  );
}

function niceCeil(v: number) {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}


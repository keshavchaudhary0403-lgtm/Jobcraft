import { IndianRupee, SlidersHorizontal, TrendingUp } from "lucide-react";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getSettings, monthStartIST } from "@/lib/ai";
import { FEATURES, FEATURE_KEYS, effectiveLimit, type FeatureLimits } from "@/lib/features";
import { PALETTE, SPEND_LABEL } from "@/lib/usage-labels";
import { Meter, Panel } from "@/components/ui";
import { DailyBars } from "@/components/SpendCharts";
import type { Profile } from "@/lib/types";

/** Now, as India time (read once per request on the server). */
const istNow = () => new Date(Date.now() + 5.5 * 3600 * 1000);
const rupees = (n: number) => `₹${n < 10 ? n.toFixed(2) : Math.round(n).toLocaleString("en-IN")}`;

/**
 * The person's own AI use this month, laid out like the admin view: spend against their limit,
 * spend by day, where it goes, and which AI features they can use.
 */
export async function MyAiUsage({ profile }: { profile: Profile }) {
  const supabase = await createClient();
  const settings = await getSettings(createServiceClient());
  const { data } = await supabase.from("usage_events").select("feature, cost_usd, created_at").eq("user_id", profile.id).gte("created_at", monthStartIST());

  // India "today" and this month's days
  const nowIst = istNow();
  const y = nowIst.getUTCFullYear();
  const m = nowIst.getUTCMonth();
  const today = nowIst.getUTCDate();
  const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const monthName = nowIst.toLocaleString("en-IN", { month: "long", timeZone: "UTC" });

  const byFeature = new Map<string, { inr: number; n: number }>();
  const daily: Record<string, number> = {};
  for (const r of data ?? []) {
    const inr = Number(r.cost_usd) * settings.usd_to_inr;
    const k = SPEND_LABEL[r.feature] ?? r.feature;
    const x = byFeature.get(k) ?? { inr: 0, n: 0 };
    byFeature.set(k, { inr: x.inr + inr, n: x.n + 1 });
    const day = new Date(new Date(r.created_at).getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
    daily[day] = (daily[day] ?? 0) + inr;
  }
  const features = [...byFeature.entries()].sort((a, b) => b[1].inr - a[1].inr);
  const spent = features.reduce((t, [, v]) => t + v.inr, 0);
  const uses = features.reduce((t, [, v]) => t + v.n, 0);
  const days = Array.from({ length: daysInMonth }, (_, i) => {
    const d = i + 1;
    const key = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    return { d, key, v: daily[key] ?? 0, future: d > today };
  });
  const projected = today > 0 ? (spent / today) * daysInMonth : spent;
  const mode = profile.ai_mode ?? "real";
  // demo answers cost nothing, so a demo account has no limit to show
  const limit = mode === "demo" ? null : profile.monthly_limit_inr ?? settings.default_monthly_limit_inr;
  const share = limit ? spent / limit : 0;

  const tiles = [
    { label: "Left this month", value: limit != null ? rupees(Math.max(0, limit - spent)) : mode === "demo" ? "Free" : "No limit", sub: limit != null ? `of ${rupees(limit)}` : "", bar: limit ? Math.max(0, 1 - share) : null },
    { label: "Projected by month end", value: rupees(projected), sub: `Day ${today} of ${daysInMonth}`, bar: limit ? projected / limit : today / daysInMonth, warn: limit != null && projected > limit },
    { label: "AI requests", value: uses.toLocaleString("en-IN"), sub: uses ? `${rupees(spent / uses)} each on average` : "None yet", bar: null },
  ];

  return (
    <div className="space-y-5">
      {/* Headline band */}
      <section className="dark-card hero-band fade-up grid content-center gap-5 p-6 sm:p-7 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-center">
        <div className="min-w-0 lg:w-[280px]">
          <div className="flex items-center gap-2 text-[0.84rem] text-white/85">
            Spent in {monthName}
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[0.72rem] font-semibold text-white">{mode === "real" ? "Real AI" : mode === "demo" ? "Demo AI · free" : "AI off"}</span>
          </div>
          <div className="mt-1 font-display text-[2.3rem] font-bold leading-none tabular-nums text-white">{rupees(spent)}</div>
          {limit != null && limit > 0 ? (
            <>
              <Meter value={share} color={share >= 0.9 ? "var(--clay)" : "var(--hero-accent)"} track="rgba(255,255,255,.18)" height={6} className="mt-2.5" />
              <div className="mt-2 text-[0.86rem] text-white/85">
                {share >= 1 ? "Limit reached - AI pauses until the 1st" : <><b className="text-white">{Math.round(share * 100)}%</b> of your {rupees(limit)} monthly limit</>}
              </div>
            </>
          ) : <div className="mt-2 text-[0.88rem] text-white/85">{mode === "demo" ? "Demo answers are free" : "No monthly limit"} · resets on the 1st</div>}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {tiles.map((k, i) => (
            <div key={k.label} data-tone={i} className="stat-tile rounded-2xl px-4 py-3">
              <div className="truncate text-[0.78rem] text-white/85">{k.label}</div>
              <div className={`mt-0.5 font-display text-[1.35rem] font-bold leading-tight tabular-nums ${k.warn ? "text-[var(--hero-accent)]" : "text-white"}`}>{k.value}</div>
              {k.bar != null ? (
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(k.bar * 100, k.bar > 0 ? 4 : 0))}%`, background: "var(--hero-accent)" }} /></div>
              ) : (
                <div className="mt-1.5 truncate text-[0.74rem] text-white/85">{k.sub}</div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Spend: by day and by feature */}
      <div className="grid items-stretch gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Panel title="Daily AI spend" sub={`${monthName} · India time`} icon={<TrendingUp size={15} />}>
          <DailyBars days={days} height="13rem" />
        </Panel>
        <Panel title="Where it goes" sub="Your spend by feature this month" icon={<IndianRupee size={15} />}>
          {features.length === 0 ? (
            <p className="text-muted">{mode === "demo" ? "Demo answers are free." : "No AI used yet this month."}</p>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex h-3 w-full gap-1">
                {features.map(([f, v], i) => <span key={f} className="rounded-full" data-tip={`${f}: ${rupees(v.inr)} (${Math.round((v.inr / spent) * 100)}%)`} style={{ flex: Math.max(v.inr, spent * 0.01), background: PALETTE[i % PALETTE.length] }} />)}
              </div>
              <ul className="w-full space-y-2.5">
                {features.map(([f, v], i) => (
                  <li key={f} className="flex items-center gap-2.5 text-[0.9rem]">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} />
                    <span className="min-w-0 flex-1 truncate font-medium">{f}</span>
                    <span className="text-[0.8rem] tabular-nums text-muted">{v.n} use{v.n === 1 ? "" : "s"}</span>
                    <span className="w-10 text-right tabular-nums text-muted">{Math.round((v.inr / spent) * 100)}%</span>
                    <b className="w-16 text-right font-display tabular-nums">{rupees(v.inr)}</b>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
      </div>

      <Panel title="What you can use" sub="Limits your admin has set for you" icon={<SlidersHorizontal size={15} />}>
        <ul className="grid gap-x-6 sm:grid-cols-2 xl:grid-cols-3">
          {FEATURE_KEYS.map((f) => {
            const n = effectiveLimit(f, profile.feature_limits as FeatureLimits | null, settings.feature_limits as FeatureLimits);
            const off = mode === "off" || n <= 0 || (f === "voice" && !profile.voice_enabled);
            return (
              <li key={f} className="flex items-center justify-between gap-2 border-b border-line py-2.5 text-[0.88rem]">
                <span className={`truncate ${off ? "text-muted" : "font-medium text-ink"}`}>{FEATURES[f].label}</span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[0.78rem] tabular-nums ${off ? "bg-line-2 text-faint" : "bg-good-soft text-good"}`}>{off ? "Off" : `${n} / ${FEATURES[f].per}`}</span>
              </li>
            );
          })}
        </ul>
      </Panel>
    </div>
  );
}

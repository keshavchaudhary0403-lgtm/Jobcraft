import { currentUser } from "@/lib/current-user";
import { createClient } from "@/lib/supabase/server";
import { formatTitle } from "@/lib/profile-format";
import { sameJob } from "@/lib/job-dupes";

/**
 * Is this job already saved? (same link, or same company + role) - with its stage, so the panel can say "Already applied" - and its saved outreach, so it isn't written (and paid for) twice.
 * Also the user's colleges and past employers (from their latest referral finder) for the panel's referral searches.
 * Used by the extension panel. Reads only, no AI.
 */
export async function POST(req: Request) {
  const supabase = await createClient();
  const user = await currentUser(supabase);
  if (!user) return Response.json({ error: "Not logged in" }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { url?: string; company?: string; role?: string; location?: string };
  const job = { job_url: b.url && /^https?:\/\//.test(b.url) ? b.url : null, company: formatTitle(String(b.company ?? ""), 80), role: formatTitle(String(b.role ?? "")), location: String(b.location ?? "") || null };
  const { data: mine } = await supabase.from("applications").select("id, company, role, location, job_url, created_at, analysis, status, stage_dates, referral, outreach").eq("user_id", user.id);
  const hit = (mine ?? []).find((a) => sameJob(a, job));
  const latest = (mine ?? []).filter((a) => a.referral).sort((a, b) => b.created_at.localeCompare(a.created_at))[0]?.referral as { schools?: string[]; past_companies?: string[] } | undefined;
  const dates = (hit?.stage_dates ?? {}) as Record<string, string>;
  return Response.json({
    match: hit ? { id: hit.id, company: hit.company, role: hit.role, created_at: hit.created_at, analysed: !!hit.analysis, by: sameJob(hit, job), location: hit.location, status: hit.status, status_at: dates[hit.status] ?? null, outreach: hit.outreach ?? null } : null,
    network: { schools: (latest?.schools ?? []).slice(0, 3), past: (latest?.past_companies ?? []).slice(0, 4) },
  });
}

import { currentUser } from "@/lib/current-user";
import { createClient } from "@/lib/supabase/server";
import { jobKey } from "@/lib/job-dupes";
import { baseName } from "@/lib/company-domain";
import { moveTo, reached } from "@/lib/stages";
import { todayIST } from "@/lib/followups";
import type { Application } from "@/lib/types";

const norm = (s?: string | null) => (s ?? "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
const brand = (s?: string | null) => norm(baseName(s ?? ""));

/**
 * The extension saw an application's confirmation page ("Thank you for applying").
 * Marks the matching saved job as Applied today: the same listing link, or the only saved job at that company
 * (narrowed by role when there are several). Several possible jobs -> returns them to choose from; none -> nothing.
 * `id` marks that job directly (the user picked it).
 */
export async function POST(req: Request) {
  const supabase = await createClient();
  const user = await currentUser(supabase);
  if (!user) return Response.json({ error: "Log in to Jobcraft first." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { id?: string; url?: string; company?: string; role?: string };

  const { data } = await supabase.from("applications").select("*").eq("user_id", user.id).returns<Application[]>();
  const jobs = data ?? [];
  const open = jobs.filter((a) => reached(a) === 0 && a.status === "saved");

  let pick: Application[] = [];
  if (b.id) pick = jobs.filter((a) => a.id === b.id);
  else {
    const key = jobKey(b.url);
    const byLink = jobs.filter((a) => key && jobKey(a.job_url) === key);
    if (byLink.length) pick = byLink;
    else {
      const co = brand(b.company);
      const sameCo = co.length >= 2 ? open.filter((a) => { const c = brand(a.company); return c === co || (c.length >= 4 && (c.includes(co) || co.includes(c))); }) : [];
      const r = norm(b.role);
      const sameRole = r ? sameCo.filter((a) => { const x = norm(a.role); return x === r || (x.length >= 6 && (x.includes(r) || r.includes(x))); }) : [];
      pick = sameRole.length ? sameRole : sameCo;
    }
  }

  if (!pick.length) return Response.json({ none: true });
  if (pick.length > 1) return Response.json({ choices: pick.slice(0, 5).map((a) => ({ id: a.id, company: a.company, role: a.role, location: a.location })) });
  const job = pick[0];
  if (reached(job) >= 1) return Response.json({ already: { id: job.id, company: job.company, role: job.role, status: job.status } });

  const patch = moveTo(job, "applied", todayIST());
  let { error } = await supabase.from("applications").update(patch).eq("id", job.id);
  if (error && /stage_dates/i.test(error.message)) ({ error } = await supabase.from("applications").update({ status: patch.status, applied_on: patch.applied_on }).eq("id", job.id));
  if (error) return Response.json({ error: "Couldn't update the job." }, { status: 500 });
  return Response.json({ marked: { id: job.id, company: job.company, role: job.role } });
}

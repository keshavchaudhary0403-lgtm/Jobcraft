import { currentUser } from "@/lib/current-user";
import { createClient } from "@/lib/supabase/server";
import { fetchDescription, type Ats } from "@/lib/discover";
import { findDomain } from "@/lib/company-brand";
import { formatCity } from "@/lib/profile-format";
import { jobKey } from "@/lib/job-dupes";

/**
 * A found job: "save" adds it to Jobcraft (fetching its full description now), "dismiss" hides it, "restore" undoes that.
 */
export async function POST(req: Request) {
  const supabase = await createClient();
  const user = await currentUser(supabase);
  if (!user) return Response.json({ error: "Log in to Jobcraft first." }, { status: 401 });
  const { id, kind, action } = (await req.json().catch(() => ({}))) as { id?: string; kind?: "follow" | "catalog"; action?: "save" | "dismiss" | "restore" };
  const catalog = kind === "catalog";
  // a job from Jobcraft's catalog (shared, read-only) or from one of the user's followed companies
  const { data: j } = catalog
    ? await supabase.from("catalog_jobs").select("*, catalog_companies(ats, slug)").eq("id", id ?? "").single()
    : await supabase.from("discovered_jobs").select("*, watch_companies(ats, slug)").eq("id", id ?? "").eq("user_id", user.id).single();
  if (!j) return Response.json({ error: "Job not found." }, { status: 404 });
  const mark = (status: "saved" | "dismissed" | "new") =>
    catalog
      ? status === "new"
        ? supabase.from("catalog_job_state").delete().eq("user_id", user.id).eq("job_id", j.id)
        : supabase.from("catalog_job_state").upsert({ user_id: user.id, job_id: j.id, status, updated_at: new Date().toISOString() })
      : supabase.from("discovered_jobs").update({ status }).eq("id", j.id);

  if (action === "dismiss" || action === "restore") {
    await mark(action === "dismiss" ? "dismissed" : "new");
    return Response.json({ ok: true });
  }

  // Already in Jobcraft (same link)? Point to it.
  const { data: mine } = await supabase.from("applications").select("id, job_url").eq("user_id", user.id);
  const same = (mine ?? []).find((a) => jobKey(a.job_url) === jobKey(j.url));
  if (same) {
    await mark("saved");
    return Response.json({ appId: same.id });
  }
  const w = (catalog ? j.catalog_companies : j.watch_companies) as { ats: Ats; slug: string };
  const jd = await fetchDescription(w.ats, w.slug, j.ext_id);
  if (jd.split(/\s+/).length < 30) return Response.json({ error: "Couldn't read this job's description. Open the listing and save it with the extension." }, { status: 502 });
  const company_domain = await findDomain(j.company);
  const row = { user_id: user.id, jd, job_url: j.url, company: j.company, role: j.role, location: formatCity(String(j.location ?? "").split(/[/·]/)[0]) || null, company_type: null };
  let { data: app, error } = await supabase.from("applications").insert({ ...row, company_domain }).select("id").single();
  if (error) ({ data: app, error } = await supabase.from("applications").insert(row).select("id").single());
  if (error || !app) return Response.json({ error: "Couldn't save the job." }, { status: 500 });
  await mark("saved");
  return Response.json({ appId: app.id });
}

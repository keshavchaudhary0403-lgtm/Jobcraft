import { currentUser } from "@/lib/current-user";
import { createClient } from "@/lib/supabase/server";
import { BLOCKS_SERVERS } from "@/lib/role-search";
import { htmlToText } from "@/lib/discover";
import { pageText } from "@/lib/careers";
import { findDomain } from "@/lib/company-brand";
import { formatCity } from "@/lib/profile-format";
import { jobKey } from "@/lib/job-dupes";

/** Save a job found by the role search into Jobcraft, reading its description from the job's own page. */
export async function POST(req: Request) {
  const supabase = await createClient();
  const user = await currentUser(supabase);
  if (!user) return Response.json({ error: "Log in to Jobcraft first." }, { status: 401 });
  const j = (await req.json().catch(() => ({}))) as { url?: string; title?: string; company?: string; location?: string | null };
  let host = "";
  try { host = new URL(j.url ?? "").hostname; } catch { return Response.json({ error: "Bad link." }, { status: 400 }); }
  if (BLOCKS_SERVERS.test(host)) return Response.json({ error: "This site doesn't let Jobcraft read it. Open the listing and save it with the Jobcraft extension.", open: true }, { status: 422 });

  const { data: mine } = await supabase.from("applications").select("id, job_url").eq("user_id", user.id);
  const same = (mine ?? []).find((a) => jobKey(a.job_url) === jobKey(j.url));
  if (same) return Response.json({ appId: same.id });

  const r = await fetch(j.url!, { headers: { "User-Agent": "JobcraftBot/1.0 (+https://jobcraft-sooty.vercel.app)" }, redirect: "follow", signal: AbortSignal.timeout(12000) }).catch(() => null);
  if (!r?.ok) return Response.json({ error: "Couldn't open the job page. Open it and save it with the extension.", open: true }, { status: 422 });
  const html = await r.text();
  // the job's own description: embedded job data first, else the page text
  const ld = html.match(/"description"\s*:\s*"((?:[^"\\]|\\.){200,})"/);
  let jd = "";
  if (ld) { try { jd = htmlToText(JSON.parse(`"${ld[1]}"`)); } catch {} }
  if (jd.split(/\s+/).length < 80) jd = pageText(html, r.url).text.slice(0, 12000);
  if (jd.split(/\s+/).length < 80) return Response.json({ error: "Couldn't read the description there. Open it and save it with the extension.", open: true }, { status: 422 });

  const company = String(j.company ?? "").trim().slice(0, 80) || host;
  const row = { user_id: user.id, jd: jd.slice(0, 30000), job_url: j.url!, company, role: String(j.title ?? "").trim().slice(0, 160), location: formatCity(String(j.location ?? "")) || null, company_type: null };
  let { data: app, error } = await supabase.from("applications").insert({ ...row, company_domain: await findDomain(company) }).select("id").single();
  if (error) ({ data: app, error } = await supabase.from("applications").insert(row).select("id").single());
  if (error || !app) return Response.json({ error: "Couldn't save the job." }, { status: 500 });
  return Response.json({ appId: app.id });
}

import { currentUser } from "@/lib/current-user";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { aiErrorMessage, checkLimits, logUsage, runStructured, SEARCH_USD, webResearch } from "@/lib/ai";
import { extractionModel } from "@/lib/page-text";
import { checkJob } from "@/lib/role-search";
import { featureLimit, gateResponse } from "@/lib/rate-limit";
import type { Profile } from "@/lib/types";

export const maxDuration = 300;

const SCHEMA = {
  type: "object", additionalProperties: false, required: ["jobs"],
  properties: { jobs: { type: "array", items: { type: "object", additionalProperties: false, required: ["title", "company", "location", "url", "posted", "site"], properties: {
    title: { type: "string" }, company: { type: "string" }, location: { type: ["string", "null"] }, url: { type: "string" }, posted: { type: ["string", "null"] }, site: { type: ["string", "null"] },
  } } } },
} as const;

/**
 * Role search, on the user's click: the AI searches the live web for open jobs for one role in India,
 * every result link is checked (it must be one the search really found; readable pages must show the job),
 * and the results are saved so the user sees them on Discover.
 */
export async function POST(req: Request) {
  const supabase = await createClient();
  const user = await currentUser(supabase);
  if (!user) return Response.json({ error: "Log in to Jobcraft first." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { role?: string; location?: string };
  const role = String(b.role ?? "").trim().slice(0, 100);
  const location = String(b.location ?? "").trim().slice(0, 60);
  if (role.length < 3) return Response.json({ error: "Pick or type a role." }, { status: 400 });

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single<Profile>();
  if (!profile?.is_active) return Response.json({ error: "Your account is paused." }, { status: 403 });
  // searches a day: set per person in the admin panel (Role search); 0 = switched off
  const PER_DAY = await featureLimit("role_search", profile.feature_limits);
  if (PER_DAY <= 0) return gateResponse("off", "role_search");
  const since = new Date(Date.now() - 864e5).toISOString();
  const { count } = await supabase.from("role_searches").select("id", { count: "exact", head: true }).eq("user_id", user.id).gte("created_at", since);
  if ((count ?? 0) >= PER_DAY) return Response.json({ error: `That's ${PER_DAY} searches today - try again tomorrow.` }, { status: 429 });

  const admin = createServiceClient();
  const limits = await checkLimits(admin, user.id, profile);
  if (limits.error) return Response.json({ error: limits.error }, { status: 402 });
  // demo: sample results that open real job-board searches for the role - no AI call, nothing saved
  if (limits.demo) {
    const q = encodeURIComponent(role);
    const where = location || "India";
    const results = [
      { title: role, company: "LinkedIn Jobs", location: where, url: `https://www.linkedin.com/jobs/search/?keywords=${q}&location=${encodeURIComponent(where)}`, posted: "Demo sample", site: "linkedin.com", check: "check" },
      { title: role, company: "Naukri", location: where, url: `https://www.naukri.com/${role.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-jobs`, posted: "Demo sample", site: "naukri.com", check: "check" },
      { title: role, company: "Indeed", location: where, url: `https://in.indeed.com/jobs?q=${q}&l=${encodeURIComponent(where)}`, posted: "Demo sample", site: "indeed.com", check: "check" },
    ];
    await new Promise((r) => setTimeout(r, 1500));
    return Response.json({ search: { id: `demo-${Date.now()}`, role, location: location || null, results, created_at: new Date().toISOString() }, left: PER_DAY - (count ?? 0) });
  }

  try {
    const research = await webResearch({
      model: limits.settings.model,
      userId: user.id,
      maxSearches: 5,
      instructions: "You find real, currently open job postings in India for job seekers. Only list postings you actually found in search results, with their exact links. Never invent a posting, company or link.",
      prompt: `Find job openings that are open now in India for the role "${role}"${location ? `, in or near ${location} (remote roles in India are fine)` : ""}.
Search job boards (LinkedIn Jobs, Naukri, Indeed, Instahyre, iimjobs, foundit, Hirist) and company careers pages. Prefer postings from the last 30 days, and similar titles that are the same job.
For each opening list: job title | company | city | direct link to the posting | when posted | site. Up to 15 openings, best matches first.`,
    });
    const { data } = await runStructured<{ jobs: { title: string; company: string; location: string | null; url: string; posted: string | null; site: string | null }[] }>({
      model: extractionModel(),
      userId: user.id,
      name: "role_search",
      schema: SCHEMA,
      effort: "low",
      instructions: "Copy the job postings listed in these research notes into the schema. Use the exact links from the notes. Skip anything without a link.",
      input: `${research.text}\n\nLINKS FOUND:\n${research.sources.map((s) => `${s.title} ${s.url}`).join("\n")}`,
    });
    // only links the search really saw (never one the AI made up), then check each page
    const seen = new Set(research.sources.map((s) => s.url));
    const real = (data.jobs ?? []).filter((j) => /^https?:\/\//.test(j.url) && (seen.has(j.url) || research.text.includes(j.url))).slice(0, 15);
    const checked = await Promise.all(real.map(async (j) => ({ ...j, check: await checkJob(j.url, j.title) })));
    const results = checked.filter((j) => j.check !== "closed");
    const { data: row } = await supabase.from("role_searches").insert({ user_id: user.id, role, location: location || null, results, sources: research.sources.slice(0, 30) }).select("id, role, location, results, created_at").single();
    await logUsage(admin, { userId: user.id, feature: "role_search", model: limits.settings.model, usage: research.usage, extraUsd: research.searches * SEARCH_USD });
    return Response.json({ search: row, left: PER_DAY - (count ?? 0) - 1 });
  } catch (err) {
    console.error("role search", err);
    return Response.json({ error: aiErrorMessage(err) }, { status: 500 });
  }
}

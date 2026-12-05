import { currentUser } from "@/lib/current-user";
import { aiLimited, gateResponse } from "@/lib/rate-limit";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { aiErrorMessage, checkLimits, logUsage, runStructured, SEARCH_USD, webResearch } from "@/lib/ai";
import { buildTask, SCHEMAS, type CompanyBrief } from "@/lib/tasks";
import { DEMO, demoStructured } from "@/lib/demo";
import type { Application, Profile } from "@/lib/types";

export const maxDuration = 300;

/**
 * Company brief from live web research: the AI searches the web (funding, financials, news, ratings,
 * leadership), then the findings are shaped into insight cards. Sources are kept with the brief.
 */
export async function POST(req: Request) {
  const supabase = await createClient();
  const user = await currentUser(supabase);
  if (!user) return Response.json({ error: "Not logged in" }, { status: 401 });
  const { applicationId } = (await req.json().catch(() => ({}))) as { applicationId?: string };
  const [{ data: profile }, { data: app }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single<Profile>(),
    supabase.from("applications").select("*").eq("id", applicationId ?? "").single<Application>(),
  ]);
  if (!profile || !app) return Response.json({ error: "Job not found" }, { status: 404 });
  if (!profile.is_active) return Response.json({ error: "Your account is paused." }, { status: 403 });

  const admin = createServiceClient();
  const gate = await aiLimited(user.id, "company_brief", profile.feature_limits);
  if (gate) return gateResponse(gate, "company_brief");
  const limits = await checkLimits(admin, user.id, profile);
  if (limits.error) return Response.json({ error: limits.error }, { status: 402 });
  const model = limits.settings.model;
  const company = app.company.replace(/\(.*?\)/g, "").trim();

  try {
    let brief: CompanyBrief;
    let sources: { url: string; title: string }[] = [];
    if (DEMO || limits.demo) brief = await demoStructured<CompanyBrief>("company_brief");
    else {
      const research = await webResearch({
        model,
        userId: user.id,
        maxSearches: 6,
        instructions: "You research companies for job seekers in India. Report facts with their dates and the source for each. If you cannot find something, say 'not found' - never guess.",
        prompt: `Research the company "${company}"${app.location ? ` (job location: ${app.location})` : ""}${app.company_domain ? `, website ${app.company_domain}` : ""} for a candidate applying for "${app.role}". Find:
1. Basics: what they do, founded year, HQ, founders, current CEO, employee count, cities / countries they operate in.
2. Funding: every round you can find (date, round, amount, lead investors), total raised, latest valuation, whether listed. Check Tracxn, Entrackr, Inc42, YourStory, Economic Times, Crunchbase.
3. Financials: revenue and profit/loss for the last 3 financial years (Entrackr / Inc42 / annual reports / exchange filings).
4. News from the last 18 months: expansion, launches, funding, leadership changes, layoffs, legal issues - with dates and links.
5. Employee ratings (AmbitionBox, Glassdoor) and what employees say.
6. Leadership team and main competitors.
Write findings as short bullet notes under these 6 headings, each fact with its date and source link.`,
      });
      const shaped = await runStructured<CompanyBrief>({
        model,
        userId: user.id,
        name: "company_brief",
        schema: SCHEMAS.company_brief,
        effort: "low",
        ...buildTask("company_brief", { profile, app, extra: { research: `${research.text}\n\nSOURCES:\n${research.sources.map((s) => `- ${s.title} ${s.url}`).join("\n")}` } }),
      });
      brief = shaped.data;
      sources = research.sources.slice(0, 20);
      const usage = research.usage && shaped.usage
        ? { input: research.usage.input + shaped.usage.input, cached: research.usage.cached + shaped.usage.cached, cacheWrite: research.usage.cacheWrite + shaped.usage.cacheWrite, output: research.usage.output + shaped.usage.output }
        : research.usage ?? shaped.usage;
      await logUsage(admin, { userId: user.id, feature: "company_brief", model, usage, extraUsd: research.searches * SEARCH_USD });
    }
    const saved = { ...brief, sources, made_at: new Date().toISOString(), v: 2 };
    await supabase.from("applications").update({ company_brief: saved }).eq("id", app.id);
    return Response.json({ data: saved });
  } catch (err) {
    console.error("company brief", err);
    return Response.json({ error: aiErrorMessage(err), ...(process.env.NODE_ENV !== "production" ? { detail: String(err).slice(0, 500) } : {}) }, { status: 500 });
  }
}

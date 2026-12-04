import { createServiceClient } from "@/lib/supabase/server";
import { cronAllowed } from "@/lib/cron-auth";
import { ingestCareersPage, type Company } from "@/lib/crawl";
import { pageText } from "@/lib/careers";

export const maxDuration = 60;

/**
 * The Mac catch-up sends a careers page it rendered in a real browser (HTML); Jobcraft picks the jobs out
 * of it like any other careers page. Only for pages already in the catalog.
 */
export async function POST(req: Request) {
  if (!cronAllowed(req)) return Response.json({ error: "Not allowed." }, { status: 401 });
  const { id, html, url } = (await req.json().catch(() => ({}))) as { id?: string; html?: string; url?: string };
  if (!id || !html) return Response.json({ error: "Missing page." }, { status: 400 });
  const db = createServiceClient();
  const { data: c } = await db.from("catalog_companies").select("*").eq("id", id).eq("ats", "careers").single<Company>();
  if (!c) return Response.json({ error: "Not a catalog careers page." }, { status: 404 });
  const page = pageText(html.slice(0, 3_000_000), url || c.slug);
  if (page.text.length < 200) {
    await db.from("catalog_companies").update({ crawled_at: new Date().toISOString(), last_error: "Rendered page was empty" }).eq("id", c.id);
    return Response.json({ jobs: 0, note: "empty page" });
  }
  try {
    const n = await ingestCareersPage(db, c, page);
    return Response.json({ jobs: n, unchanged: n === -1 });
  } catch (e) {
    console.error("ingest", c.name, e);
    return Response.json({ error: "Couldn't read the jobs on that page." }, { status: 500 });
  }
}

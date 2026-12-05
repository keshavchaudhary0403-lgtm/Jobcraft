import { createServiceClient } from "@/lib/supabase/server";
import { cronAllowed } from "@/lib/cron-auth";
import { getSettings } from "@/lib/ai";

export const dynamic = "force-dynamic";

/** For the Mac catch-up: careers pages the server couldn't read (they need a browser, or block cloud servers). */
export async function GET(req: Request) {
  if (!cronAllowed(req)) return Response.json({ error: "Not allowed." }, { status: 401 });
  const db = createServiceClient();
  // careers-page AI switched off in Admin: nothing for the Mac to read
  if (!(await getSettings(db)).careers_ai) return Response.json({ pages: [], off: true });
  const { data } = await db
    .from("catalog_companies")
    .select("id, name, slug, last_error, crawled_at")
    .eq("active", true)
    .eq("ats", "careers")
    .or("needs_browser.eq.true,last_error.not.is.null");
  // never pages whose robots.txt says no - the catch-up follows the same rules as the server
  const pages = (data ?? []).filter((c) => !/robots\.txt/i.test(c.last_error ?? ""));
  return Response.json({ pages: pages.map((c) => ({ id: c.id, name: c.name, url: c.slug, why: c.last_error })) });
}

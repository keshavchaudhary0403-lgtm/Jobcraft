import { currentUser } from "@/lib/current-user";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { crawl } from "@/lib/crawl";
import { CATALOG } from "@/lib/catalog";

export const maxDuration = 30;

/**
 * Backup for the daily crawl: when someone opens Discover and the catalog wasn't read in the last day
 * (first run, or the scheduled job didn't run), read the oldest companies now - a short batch.
 */
export async function POST() {
  const supabase = await createClient();
  const user = await currentUser(supabase);
  if (!user) return Response.json({ error: "Log in to Jobcraft first." }, { status: 401 });
  const db = createServiceClient();
  const day = new Date(Date.now() - 24 * 3600e3).toISOString();
  const { data, error } = await db.from("catalog_companies").select("id").or(`crawled_at.is.null,crawled_at.lt.${day}`).limit(1);
  const { count } = await db.from("catalog_companies").select("id", { count: "exact", head: true });
  // nothing to do when every company in the list is in the catalog and was read today
  if (error || ((count ?? 0) >= CATALOG.length && !data?.length)) return Response.json({ crawled: 0 });
  const r = await crawl(db, 20000);
  return Response.json({ crawled: r.companies, jobs: r.jobs });
}

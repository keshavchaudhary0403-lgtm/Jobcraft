import type { SupabaseClient } from "@supabase/supabase-js";
import { CATALOG } from "./catalog";
import { fetchBoard, nearby, type Ats } from "./discover";
import { refreshWatch, type Watch } from "./discover-server";

type Company = { id: string; name: string; ats: Ats; slug: string; crawled_at: string | null };

/** Read one catalog company's board: add new jobs, refresh known ones, drop the ones that closed. */
async function crawlCompany(db: SupabaseClient, c: Company) {
  const board = await fetchBoard(c.ats, c.slug);
  const now = new Date().toISOString();
  if (!board) {
    await db.from("catalog_companies").update({ crawled_at: now, last_error: "Board not reachable" }).eq("id", c.id);
    return 0;
  }
  const rows = board.jobs.slice(0, 1500).map((j) => ({
    company_id: c.id, company: c.name, role: j.role.slice(0, 200), location: j.location.slice(0, 200) || null, url: j.url,
    ext_id: j.ext_id.slice(0, 300), team: j.team.slice(0, 120) || null, posted_at: j.posted_at, last_seen: now, near_india: nearby(j.location),
  }));
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await db.from("catalog_jobs").upsert(rows.slice(i, i + 500), { onConflict: "company_id,ext_id" });
    if (error) {
      await db.from("catalog_companies").update({ crawled_at: now, last_error: error.message.slice(0, 200) }).eq("id", c.id);
      return 0;
    }
  }
  await db.from("catalog_jobs").delete().eq("company_id", c.id).lt("last_seen", now);
  await db.from("catalog_companies").update({ crawled_at: now, last_error: null, job_count: rows.length }).eq("id", c.id);
  return rows.length;
}

/**
 * The daily crawl (also safe to run more often): sync the catalog list, then read the companies not read for
 * the longest first, a few at a time, until the time budget is used. Then refresh users' followed companies.
 */
export async function crawl(db: SupabaseClient, budgetMs = 45000) {
  const start = Date.now();
  await db.from("catalog_companies").upsert(CATALOG.map((c) => ({ name: c.name, ats: c.ats, slug: c.slug, grp: c.grp })), { onConflict: "ats,slug" });
  const { data } = await db.from("catalog_companies").select("id, name, ats, slug, crawled_at").eq("active", true).order("crawled_at", { ascending: true, nullsFirst: true }).returns<Company[]>();
  const queue = [...(data ?? [])];
  let companies = 0, jobs = 0;
  const worker = async () => {
    while (queue.length && Date.now() - start < budgetMs) {
      const c = queue.shift()!;
      jobs += await crawlCompany(db, c).catch(() => 0);
      companies++;
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));

  // followed companies (each user's watchlist) that weren't refreshed today
  let followed = 0;
  if (Date.now() - start < budgetMs) {
    const stale = new Date(Date.now() - 20 * 3600e3).toISOString();
    const { data: watches } = await db.from("watch_companies").select("*").or(`refreshed_at.is.null,refreshed_at.lt.${stale}`).limit(30).returns<Watch[]>();
    const profiles = new Map<string, { target_role: string | null; current_title: string | null; city: string | null }>();
    for (const w of watches ?? []) {
      if (Date.now() - start > budgetMs) break;
      if (!profiles.has(w.user_id)) {
        const { data: p } = await db.from("profiles").select("target_role, current_title, city").eq("id", w.user_id).single();
        profiles.set(w.user_id, p ?? { target_role: null, current_title: null, city: null });
      }
      if ((await refreshWatch(db, w, profiles.get(w.user_id)!).catch(() => ({ ok: false }))).ok) followed++;
    }
  }
  return { companies, jobs, followed, left: queue.length, ms: Date.now() - start };
}

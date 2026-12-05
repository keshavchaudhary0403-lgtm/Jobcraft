import type { SupabaseClient } from "@supabase/supabase-js";
import { CATALOG } from "./catalog";
import { allowedByRobots, fetchBoard, nearby, type Ats, type BoardJob } from "./discover";
import { extractJobs, looksLikeJobs, pageHash, pageText, type PageLink } from "./careers";
import { refreshWatch, type Watch } from "./discover-server";
import { getSettings, logUsage, overTotalBudget } from "./ai";

export type Company = { id: string; name: string; ats: Ats; slug: string; grp?: string; crawled_at: string | null; page_hash?: string | null; needs_browser?: boolean };
const UA = { "User-Agent": "JobcraftBot/1.0 (+https://jobcraft-sooty.vercel.app; job listings for job seekers)" };

/** Save a company's current jobs: add new ones, refresh known ones, drop the ones that closed. */
async function storeJobs(db: SupabaseClient, c: Company, jobs: BoardJob[], extra: Record<string, unknown> = {}) {
  const now = new Date().toISOString();
  const rows = jobs.slice(0, 1500).map((j) => ({
    company_id: c.id, company: c.name, role: j.role.slice(0, 200), location: j.location.slice(0, 200) || null, url: j.url,
    ext_id: j.ext_id.slice(0, 300), team: j.team.slice(0, 120) || null, posted_at: j.posted_at, last_seen: now, near_india: nearby(j.location) || (!j.location.trim() && c.grp === "india"), // an Indian company's page with no place shown
  }));
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await db.from("catalog_jobs").upsert(rows.slice(i, i + 500), { onConflict: "company_id,ext_id" });
    if (error) {
      await db.from("catalog_companies").update({ crawled_at: now, last_error: error.message.slice(0, 200) }).eq("id", c.id);
      return 0;
    }
  }
  await db.from("catalog_jobs").delete().eq("company_id", c.id).lt("last_seen", now);
  await db.from("catalog_companies").update({ crawled_at: now, last_error: null, job_count: rows.length, ...extra }).eq("id", c.id);
  return rows.length;
}

/**
 * A careers page's text (fetched by the server, or rendered by the Mac catch-up): unchanged since last
 * time -> keep its jobs; otherwise a small AI model lists the openings on it.
 */
export async function ingestCareersPage(db: SupabaseClient, c: Company, page: { text: string; links: PageLink[] }) {
  const now = new Date().toISOString();
  const hash = pageHash(page.text);
  if (hash === c.page_hash) {
    await db.from("catalog_jobs").update({ last_seen: now }).eq("company_id", c.id);
    await db.from("catalog_companies").update({ crawled_at: now, last_error: null, needs_browser: false }).eq("id", c.id);
    return -1; // unchanged
  }
  // AI runs here without anyone clicking: only if the admin allows it and the total budget has room
  const settings = await getSettings(db);
  const skip = !settings.careers_ai ? "Reading careers pages with AI is switched off (Admin)" : (await overTotalBudget(db, settings)) ? "Monthly AI budget reached" : null;
  if (skip) {
    await db.from("catalog_companies").update({ crawled_at: now, last_error: skip }).eq("id", c.id);
    return 0;
  }
  const { jobs, usage, model } = await extractJobs(c.name, c.slug, page);
  await logUsage(db, { userId: null, feature: "careers_scan", model, usage });
  return storeJobs(db, c, jobs, { page_hash: hash, needs_browser: false });
}

/** Read one catalog company: its job feed, or its careers page. */
async function crawlCompany(db: SupabaseClient, c: Company) {
  const now = new Date().toISOString();
  const fail = async (msg: string, browser = false) => {
    await db.from("catalog_companies").update({ crawled_at: now, last_error: msg, ...(browser ? { needs_browser: true } : {}) }).eq("id", c.id);
    return 0;
  };
  if (c.ats === "careers") {
    if (!(await allowedByRobots(c.slug))) return fail("robots.txt doesn't allow reading this page");
    const r = await fetch(c.slug, { headers: UA, signal: AbortSignal.timeout(15000), redirect: "follow" }).catch(() => null);
    if (!r?.ok) return fail(`Page not reachable from the server (${r?.status ?? "network"})`, true);
    const html = await r.text();
    const ld = await fetchBoard("careers", c.slug); // jobs embedded for search engines, if any
    if (ld?.jobs.length) return storeJobs(db, c, ld.jobs, { needs_browser: false });
    const page = pageText(html, r.url || c.slug);
    if (!looksLikeJobs(page.text)) return fail("Jobs load in the browser - read by the Mac catch-up", true);
    return ingestCareersPage(db, c, page);
  }
  const board = await fetchBoard(c.ats, c.slug);
  if (!board) return fail("Board not reachable");
  return storeJobs(db, c, board.jobs);
}

/**
 * The daily crawl (also safe to run more often): sync the catalog list, then read the companies not read for
 * the longest first, a few at a time, until the time budget is used. Then refresh users' followed companies.
 */
export async function crawl(db: SupabaseClient, budgetMs = 45000) {
  const start = Date.now();
  await db.from("catalog_companies").upsert(CATALOG.map((c) => ({ name: c.name, ats: c.ats, slug: c.slug, grp: c.grp })), { onConflict: "ats,slug" });
  // a company taken off the list stops being read (its jobs age out of Discover)
  const listed = new Set(CATALOG.map((c) => `${c.ats}|${c.slug}`));
  const { data: all } = await db.from("catalog_companies").select("id, ats, slug").eq("active", true);
  const gone = (all ?? []).filter((c) => !listed.has(`${c.ats}|${c.slug}`)).map((c) => c.id);
  if (gone.length) await db.from("catalog_companies").update({ active: false }).in("id", gone);
  const { data } = await db.from("catalog_companies").select("*").eq("active", true).order("crawled_at", { ascending: true, nullsFirst: true }).returns<Company[]>();
  const queue = [...(data ?? [])];
  let companies = 0, jobs = 0;
  const worker = async () => {
    while (queue.length && Date.now() - start < budgetMs) {
      const c = queue.shift()!;
      jobs += Math.max(0, await crawlCompany(db, c).catch(() => 0));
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

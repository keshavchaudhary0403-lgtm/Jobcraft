import { requireUser } from "@/lib/auth";
import { scoreJob } from "@/lib/discover";
import { CATALOG } from "@/lib/catalog";
import { DiscoverClient, type Found, type Followed } from "./DiscoverClient";
import type { RoleSearchRow } from "./RoleSearch";

export const metadata = { title: "Discover" };

const STOP = /^(and|of|the|for|in|to|with|at|head|lead|senior|junior|sr|jr|manager|executive|associate|director|vp|officer|specialist|analyst|ii|iii)$/;

/** Postgres / PostgREST codes for a table that doesn't exist yet. */
const MISSING = new Set(["42P01", "PGRST205"]);

/** Catalog jobs seen by a crawl in the last few days are still open. */
const daysAgo = (n: number) => new Date(Date.now() - n * 864e5).toISOString();

export default async function DiscoverPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const { supabase, profile } = await requireUser();
  // words of the target role that say what the job is ("operations", "regional"), to pick catalog jobs worth ranking
  // a search from the Career map ("?q=Category Manager") picks catalog jobs for that role instead
  const words = [...new Set((q?.trim() ? q : `${profile.target_role ?? ""} ${profile.current_title ?? ""}`).toLowerCase().replace(/[^a-z ]/g, " ").split(/\s+/).filter((w) => w.length > 3 && !STOP.test(w)))].slice(0, 6);
  const since = daysAgo(3);
  let catalogQ = supabase.from("catalog_jobs").select("id, company_id, company, role, location, url, posted_at, first_seen").eq("near_india", true).gte("last_seen", since).order("posted_at", { ascending: false, nullsFirst: false }).limit(800);
  if (words.length) catalogQ = catalogQ.or(words.map((w) => `role.ilike.%${w.slice(0, 6)}%`).join(","));

  const [{ data: watches, error }, { data: followedJobs }, { data: catalog, error: catalogError }, { data: state }, { data: companies }] = await Promise.all([
    supabase.from("watch_companies").select("id, name, ats, slug, refreshed_at").order("created_at", { ascending: true }),
    supabase.from("discovered_jobs").select("id, watch_id, company, role, location, url, posted_at, first_seen, score, status").neq("status", "saved").order("score", { ascending: false }).limit(2000),
    catalogQ,
    supabase.from("catalog_job_state").select("job_id, status"),
    supabase.from("catalog_companies").select("crawled_at").eq("active", true).order("crawled_at", { ascending: false, nullsFirst: false }),
  ]);
  const { data: searches } = await supabase.from("role_searches").select("id, role, location, results, created_at").order("created_at", { ascending: false }).limit(10);
  // roles to search: the target role, then the Career map's roles
  const mapRoles = ((profile.career_map as { roles?: { title: string }[] } | null)?.roles ?? []).map((r) => r.title);
  const roles = [...new Set([profile.target_role?.split(/\s(?:in|at|for)\s|[/(|]/i)[0].trim(), ...mapRoles].filter((r): r is string => !!r))].slice(0, 6);

  const seen = new Map((state ?? []).map((s) => [s.job_id as string, s.status as string]));
  const me = q?.trim() ? { target: q, title: null, city: profile.city } : { target: profile.target_role, title: profile.current_title, city: profile.city };
  const fromCatalog: Found[] = (catalog ?? [])
    .filter((j) => seen.get(j.id) !== "saved")
    .map((j) => ({ ...j, watch_id: null, kind: "catalog" as const, status: (seen.get(j.id) === "dismissed" ? "dismissed" : "new") as Found["status"], score: scoreJob({ role: j.role, location: j.location ?? "" }, me) }))
    .filter((j) => !words.length || j.score >= 30)
    .sort((a, b) => b.score - a.score)
    .slice(0, 300);
  // followed companies' jobs are re-scored here too, so every job is ranked the same way
  const mine: Found[] = (followedJobs ?? []).map((j) => ({ ...j, kind: "follow" as const, score: scoreJob({ role: j.role, location: j.location ?? "" }, me) }));
  const urls = new Set(mine.map((j) => j.url));
  const jobs = [...mine, ...fromCatalog.filter((j) => !urls.has(j.url))];

  return (
    <DiscoverClient
      followed={(watches ?? []) as Followed[]}
      jobs={jobs}
      city={profile.city}
      initialQ={q ?? ""}
      roleSearch={{ roles, recent: (searches ?? []) as RoleSearchRow[] }}
      catalog={catalogError ? null : { companies: companies?.length ?? 0, updated: companies?.[0]?.crawled_at ?? null, stale: (companies?.length ?? 0) < CATALOG.length || (companies ?? []).some((c) => !c.crawled_at || c.crawled_at < daysAgo(1)) }}
      needsMigration={error ? (error.code === "42501" ? "014" : MISSING.has(error.code) ? "013" : null) : catalogError && (MISSING.has(catalogError.code) || catalogError.code === "42501") ? "015" : null}
    />
  );
}

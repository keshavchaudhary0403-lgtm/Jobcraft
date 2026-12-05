import { requireUser } from "@/lib/auth";
import { DiscoverClient } from "./DiscoverClient";
import type { RoleSearchRow } from "./RoleSearch";

export const metadata = { title: "Discover" };

/**
 * Discover: Jobcraft doesn't rebuild job boards. It opens the right search on LinkedIn, Naukri, Indeed and the rest
 * for the roles you want (save jobs from there with the extension), plus an on-click web search.
 */
export default async function DiscoverPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const { supabase, profile } = await requireUser();
  const { data: searches } = await supabase.from("role_searches").select("id, role, location, results, created_at").order("created_at", { ascending: false }).limit(10);
  // roles: the target role, then the Career map's roles (a Career map link adds its role too)
  const mapRoles = ((profile.career_map as { roles?: { title: string }[] } | null)?.roles ?? []).map((r) => r.title);
  const target = profile.target_role?.split(/\s(?:in|at|for)\s|[/(|]/i)[0].trim();
  const roles = [...new Set([q?.trim(), target, ...mapRoles].filter((r): r is string => !!r))].slice(0, 8);

  return <DiscoverClient roles={roles} initialRole={q?.trim() || roles[0] || ""} city={profile.city} recent={(searches ?? []) as RoleSearchRow[]} />;
}

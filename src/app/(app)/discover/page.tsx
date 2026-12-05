import { requireUser } from "@/lib/auth";
import { DiscoverClient } from "./DiscoverClient";

export const metadata = { title: "Discover" };

/**
 * Discover: Jobcraft doesn't rebuild job boards. It opens the right search on LinkedIn, Naukri, Indeed and the rest
 * for the roles you want; jobs are saved from there with the extension.
 */
export default async function DiscoverPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const { profile } = await requireUser();
  // roles: the target role, then the Career map's roles (a Career map link adds its role too)
  const mapRoles = ((profile.career_map as { roles?: { title: string }[] } | null)?.roles ?? []).map((r) => r.title);
  const target = profile.target_role?.split(/\s(?:in|at|for)\s|[/(|]/i)[0].trim();
  const roles = [...new Set([q?.trim(), target, ...mapRoles].filter((r): r is string => !!r))].slice(0, 8);

  return <DiscoverClient roles={roles} initialRole={q?.trim() || roles[0] || ""} city={profile.city} />;
}

import { requireUser } from "@/lib/auth";
import { DiscoverClient, type Found, type Followed } from "./DiscoverClient";

export const metadata = { title: "Discover" };

export default async function DiscoverPage() {
  const { supabase, profile } = await requireUser();
  const [{ data: watches, error }, { data: jobs }] = await Promise.all([
    supabase.from("watch_companies").select("id, name, ats, slug, refreshed_at").order("created_at", { ascending: true }),
    supabase.from("discovered_jobs").select("id, watch_id, company, role, location, url, posted_at, first_seen, score, status").neq("status", "saved").order("score", { ascending: false }).limit(2000),
  ]);
  return <DiscoverClient followed={(watches ?? []) as Followed[]} jobs={(jobs ?? []) as Found[]} city={profile.city} target={profile.target_role} needsMigration={error ? (error.code === "42501" ? "014" : error.code === "42P01" ? "013" : null) : null} />;
}

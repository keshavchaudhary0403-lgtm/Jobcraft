import { currentUser } from "@/lib/current-user";
import { createClient } from "@/lib/supabase/server";
import { refreshWatch, type Watch } from "@/lib/discover-server";
import type { Profile } from "@/lib/types";

/** Re-read followed companies' boards that weren't read in the last 6 hours (a few at a time). */
export async function POST() {
  const supabase = await createClient();
  const user = await currentUser(supabase);
  if (!user) return Response.json({ error: "Log in to Jobcraft first." }, { status: 401 });
  const stale = new Date(Date.now() - 6 * 3600e3).toISOString();
  const { data, error } = await supabase.from("watch_companies").select("*").eq("user_id", user.id).or(`refreshed_at.is.null,refreshed_at.lt.${stale}`).limit(6).returns<Watch[]>();
  if (error || !data?.length) return Response.json({ refreshed: 0 });
  const { data: me } = await supabase.from("profiles").select("target_role, current_title, city").eq("id", user.id).single<Pick<Profile, "target_role" | "current_title" | "city">>();
  const done = await Promise.all(data.map((w) => refreshWatch(supabase, w, me ?? {})));
  return Response.json({ refreshed: done.filter((d) => d.ok).length });
}

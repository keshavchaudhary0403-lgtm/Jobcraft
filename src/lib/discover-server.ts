import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchBoard, scoreJob, type Ats } from "./discover";

export type Watch = { id: string; user_id: string; name: string; ats: Ats; slug: string; refreshed_at: string | null };
type Me = { target_role?: string | null; current_title?: string | null; city?: string | null };

/** Re-read one followed company's board: add new jobs, refresh known ones, drop jobs that closed (unless saved / dismissed). */
export async function refreshWatch(supabase: SupabaseClient, w: Watch, me: Me) {
  const board = await fetchBoard(w.ats, w.slug);
  if (!board) return { ok: false, jobs: 0 };
  const now = new Date().toISOString();
  const rows = board.jobs.slice(0, 1500).map((j) => ({
    user_id: w.user_id, watch_id: w.id, company: w.name, role: j.role.slice(0, 200), location: j.location.slice(0, 200) || null,
    url: j.url, ext_id: j.ext_id, posted_at: j.posted_at, last_seen: now,
    score: scoreJob(j, { target: me.target_role, title: me.current_title, city: me.city }),
  }));
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await supabase.from("discovered_jobs").upsert(rows.slice(i, i + 500), { onConflict: "watch_id,ext_id" });
    if (error) return { ok: false, jobs: 0 };
  }
  await supabase.from("discovered_jobs").delete().eq("watch_id", w.id).eq("status", "new").lt("last_seen", now);
  await supabase.from("watch_companies").update({ refreshed_at: now }).eq("id", w.id);
  return { ok: true, jobs: rows.length };
}

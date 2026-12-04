import { currentUser } from "@/lib/current-user";
import { createClient } from "@/lib/supabase/server";
import { SUGGESTED, fetchBoard, parseBoard, slugGuesses, type Ats } from "@/lib/discover";
import { refreshWatch, type Watch } from "@/lib/discover-server";
import type { Profile } from "@/lib/types";

const title = (s: string) => s.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** Follow a company: from its careers link (Greenhouse / Lever / Ashby), or by name (we look for its board). */
export async function POST(req: Request) {
  const supabase = await createClient();
  const user = await currentUser(supabase);
  if (!user) return Response.json({ error: "Log in to Jobcraft first." }, { status: 401 });
  const { input, suggested } = (await req.json().catch(() => ({}))) as { input?: string; suggested?: string };
  // a suggestion chip: its known board and name
  const sug = SUGGESTED.find((x) => x.slug === suggested);
  const text = sug ? sug.name : String(input ?? "").trim().slice(0, 300);
  if (!text) return Response.json({ error: "Type a company name or paste its careers link." }, { status: 400 });

  const parsed = sug ? { ats: sug.ats, slug: sug.slug } : parseBoard(text);
  const tries: { ats: Ats; slug: string }[] = parsed
    ? [parsed]
    : /^https?:\/\/|\.[a-z]{2,}\//i.test(text)
      ? []
      : slugGuesses(text).flatMap((slug) => (["greenhouse", "lever", "ashby"] as Ats[]).map((ats) => ({ ats, slug })));
  if (!tries.length) return Response.json({ error: "That link isn't a Greenhouse, Lever or Ashby job board. Try the company's name instead." }, { status: 400 });

  let found: { ats: Ats; slug: string; name: string | null; count: number } | null = null;
  for (let i = 0; i < tries.length && !found; i += 3) {
    const batch = await Promise.all(tries.slice(i, i + 3).map(async (t) => ({ ...t, board: await fetchBoard(t.ats, t.slug) })));
    const hit = batch.find((b) => b.board && b.board.jobs.length) ?? batch.find((b) => b.board);
    if (hit?.board) found = { ats: hit.ats, slug: hit.slug, name: hit.board.name, count: hit.board.jobs.length };
  }
  if (!found) return Response.json({ error: `Couldn't find a public job board for "${text}". Paste the link of its careers page (Greenhouse, Lever or Ashby).` }, { status: 404 });

  const name = (sug?.name || found.name || (parsed ? title(found.slug) : text)).slice(0, 80);
  const { data: w, error } = await supabase.from("watch_companies").upsert({ user_id: user.id, name, ats: found.ats, slug: found.slug }, { onConflict: "user_id,ats,slug" }).select("*").single<Watch>();
  if (error || !w) return Response.json({ error: /watch_companies/.test(error?.message ?? "") ? "Run migration 013 in Supabase first." : "Couldn't follow that company." }, { status: 500 });
  const { data: me } = await supabase.from("profiles").select("target_role, current_title, city").eq("id", user.id).single<Pick<Profile, "target_role" | "current_title" | "city">>();
  await refreshWatch(supabase, w, me ?? {});
  return Response.json({ watch: { id: w.id, name: w.name, ats: w.ats }, jobs: found.count });
}

/** Unfollow (its jobs go too, except ones already saved to Jobcraft - those live on as jobs). */
export async function DELETE(req: Request) {
  const supabase = await createClient();
  const user = await currentUser(supabase);
  if (!user) return Response.json({ error: "Log in to Jobcraft first." }, { status: 401 });
  const { id } = (await req.json().catch(() => ({}))) as { id?: string };
  const { error } = await supabase.from("watch_companies").delete().eq("id", id ?? "").eq("user_id", user.id);
  return Response.json({ ok: !error });
}

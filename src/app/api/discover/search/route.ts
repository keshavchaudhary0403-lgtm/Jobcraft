import { currentUser } from "@/lib/current-user";
import { createClient } from "@/lib/supabase/server";
import { fetchBoard, nearby, slugGuesses, type Ats } from "@/lib/discover";

const title = (s: string) => s.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** Typeahead for Discover: which public job boards (Greenhouse, Lever, Ashby) exist under this company name. */
export async function GET(req: Request) {
  const supabase = await createClient();
  const user = await currentUser(supabase);
  if (!user) return Response.json({ error: "Log in to Jobcraft first." }, { status: 401 });
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 60);
  if (q.length < 2) return Response.json({ boards: [] });
  const tries = slugGuesses(q).slice(0, 3).flatMap((slug) => (["greenhouse", "lever", "ashby"] as Ats[]).map((ats) => ({ ats, slug })));
  const found = await Promise.all(tries.map(async (t) => ({ ...t, board: await fetchBoard(t.ats, t.slug) })));
  const seen = new Set<string>();
  const boards = found
    .filter((f) => f.board && f.board.jobs.length)
    .map((f) => ({ ats: f.ats, slug: f.slug, name: f.board!.name || title(f.slug), jobs: f.board!.jobs.length, india: f.board!.jobs.filter((j) => nearby(j.location)).length }))
    .filter((b) => (seen.has(`${b.ats}:${b.slug}`) ? false : (seen.add(`${b.ats}:${b.slug}`), true)))
    .sort((a, b) => b.india - a.india || b.jobs - a.jobs)
    .slice(0, 5);
  return Response.json({ boards }, { headers: { "Cache-Control": "private, max-age=300" } });
}

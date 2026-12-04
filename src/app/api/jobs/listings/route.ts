import { currentUser } from "@/lib/current-user";
import { createClient } from "@/lib/supabase/server";
import { checkListing } from "@/lib/listing";

/**
 * Check whether open jobs' listings are still up (at most 8 per call, each at most once a day).
 * POST {} = check the jobs due; POST { id, closed: true } = the extension saw the listing closed.
 */
export async function POST(req: Request) {
  const supabase = await createClient();
  const user = await currentUser(supabase);
  if (!user) return Response.json({ error: "Log in to Jobcraft first." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { id?: string; url?: string; closed?: boolean };
  const now = new Date().toISOString();

  if (b.closed && (b.id || b.url)) {
    const q = supabase.from("applications").update({ listing_closed_at: now, listing_checked_at: now }).eq("user_id", user.id).is("listing_closed_at", null);
    const { error } = b.id ? await q.eq("id", b.id) : await q.eq("job_url", b.url!);
    return Response.json({ ok: !error });
  }

  const dayAgo = new Date(Date.now() - 864e5).toISOString();
  const { data, error } = await supabase
    .from("applications")
    .select("id, job_url")
    .eq("user_id", user.id)
    .in("status", ["saved", "applied", "interviewing"])
    .is("listing_closed_at", null)
    .not("job_url", "is", null)
    .or(`listing_checked_at.is.null,listing_checked_at.lt.${dayAgo}`)
    .limit(8);
  if (error) return Response.json({ checked: 0, closed: 0 }); // before migration 013
  let closed = 0;
  await Promise.all(
    (data ?? []).map(async (a) => {
      const state = await checkListing(a.job_url);
      if (state === "closed") closed++;
      await supabase.from("applications").update({ listing_checked_at: now, ...(state === "closed" ? { listing_closed_at: now } : {}) }).eq("id", a.id);
    }),
  );
  return Response.json({ checked: data?.length ?? 0, closed });
}

import { createClient, createServiceClient } from "@/lib/supabase/server";
import { currentUser } from "@/lib/current-user";
import { crawl } from "@/lib/crawl";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * Daily crawl of the company catalog (Vercel Cron calls this every morning, see vercel.json).
 * Allowed for Vercel Cron (Authorization: Bearer CRON_SECRET) or a signed-in admin (to run it by hand).
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  let ok = !!secret && req.headers.get("authorization") === `Bearer ${secret}`;
  if (!ok) {
    const supabase = await createClient();
    const user = await currentUser(supabase);
    if (user) {
      const { data } = await supabase.from("profiles").select("is_admin").eq("id", user.id).single<{ is_admin: boolean }>();
      ok = !!data?.is_admin;
    }
  }
  if (!ok) return Response.json({ error: "Not allowed." }, { status: 401 });
  const result = await crawl(createServiceClient());
  return Response.json(result);
}

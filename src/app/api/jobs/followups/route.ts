import { currentUser } from "@/lib/current-user";
import { createClient } from "@/lib/supabase/server";
import { followDaysOf, followUp, todayIST } from "@/lib/followups";
import { stageDates } from "@/lib/stages";
import type { Application } from "@/lib/types";

/** Jobs that are due a follow-up (the extension shows the count on its icon). */
export async function GET() {
  const supabase = await createClient();
  const user = await currentUser(supabase);
  if (!user) return Response.json({ error: "Log in to Jobcraft first." }, { status: 401 });
  const { data } = await supabase.from("applications").select("*").eq("user_id", user.id).eq("status", "applied").returns<Application[]>();
  const today = todayIST();
  const { data: p } = await supabase.from("profiles").select("apply_info").eq("id", user.id).single();
  const after = followDaysOf(p);
  const due = (data ?? []).filter((a) => followUp(a, today, after).due).map((a) => ({ id: a.id, company: a.company, role: a.role, days: followUp(a, today, after).days }));
  return Response.json({ count: due.length, jobs: due });
}

/** The user sent a follow-up for this job (or wants it out of the list for another week). */
export async function POST(req: Request) {
  const supabase = await createClient();
  const user = await currentUser(supabase);
  if (!user) return Response.json({ error: "Log in to Jobcraft first." }, { status: 401 });
  const { id } = (await req.json().catch(() => ({}))) as { id?: string };
  const { data: a } = await supabase.from("applications").select("*").eq("id", id ?? "").eq("user_id", user.id).single<Application>();
  if (!a) return Response.json({ error: "Job not found." }, { status: 404 });
  const { error } = await supabase.from("applications").update({ stage_dates: { ...stageDates(a), followed_up: todayIST() } }).eq("id", a.id);
  if (error) return Response.json({ error: "Couldn't save that." }, { status: 500 });
  return Response.json({ ok: true });
}

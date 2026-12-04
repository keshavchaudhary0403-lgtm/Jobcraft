import { currentUser } from "@/lib/current-user";
import { createClient } from "@/lib/supabase/server";
import type { ApplyInfo, Profile, SavedAnswer } from "@/lib/types";

/**
 * For the extension's autofill: the user's own application details and saved answers.
 * Sent only to the user's own browser (their session), only when they press Autofill.
 */
export async function GET() {
  const supabase = await createClient();
  const user = await currentUser(supabase);
  if (!user) return Response.json({ error: "Log in to Jobcraft first." }, { status: 401 });
  const { data: p } = await supabase.from("profiles").select("*").eq("id", user.id).single<Profile>();
  if (!p) return Response.json({ error: "Profile not found." }, { status: 404 });
  const { data: auth } = await supabase.auth.getUser();
  const info: ApplyInfo = p.apply_info ?? {};
  const [first, ...rest] = (p.full_name ?? "").trim().split(/\s+/);
  const phone = (p.phone ?? "").replace(/^\+?91(?=\d{10}$)/, "");
  return Response.json({
    fields: {
      full_name: p.full_name ?? "",
      first_name: first ?? "",
      last_name: rest.join(" "),
      email: p.email || auth.user?.email || "",
      phone,
      phone_full: p.phone ? `+${p.phone.replace(/^\+/, "")}` : "",
      city: p.city ?? "",
      current_title: p.current_title ?? "",
      experience_years: p.experience_years ?? "",
      current_ctc: p.current_ctc ?? "",
      linkedin: p.linkedin_url ?? "",
      notice_period: info.notice_period ?? "",
      expected_ctc: info.expected_ctc ?? "",
      portfolio: info.portfolio_url ?? "",
      github: info.github_url ?? "",
      work_authorization: info.work_authorization ?? "",
      relocate: info.relocate ?? "",
    },
    answers: (p.saved_answers ?? []) as SavedAnswer[],
  });
}

/** Add answers the user typed on an application form to their saved answers (same question = replaced). */
export async function POST(req: Request) {
  const supabase = await createClient();
  const user = await currentUser(supabase);
  if (!user) return Response.json({ error: "Log in to Jobcraft first." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { answers?: SavedAnswer[] };
  const incoming = (b.answers ?? [])
    .map((x) => ({ q: String(x?.q ?? "").trim().slice(0, 300), a: String(x?.a ?? "").trim().slice(0, 4000) }))
    .filter((x) => x.q && x.a);
  if (!incoming.length) return Response.json({ saved: 0 });
  const { data: p } = await supabase.from("profiles").select("saved_answers").eq("id", user.id).single<{ saved_answers: SavedAnswer[] | null }>();
  const key = (q: string) => q.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const map = new Map((p?.saved_answers ?? []).map((x) => [key(x.q), x]));
  for (const x of incoming) map.set(key(x.q), x);
  const saved_answers = [...map.values()].slice(-200);
  const { error } = await supabase.from("profiles").update({ saved_answers }).eq("id", user.id);
  if (error) return Response.json({ error: /saved_answers/.test(error.message) ? "Run migration 013 in Supabase first." : "Couldn't save." }, { status: 500 });
  return Response.json({ saved: incoming.length });
}

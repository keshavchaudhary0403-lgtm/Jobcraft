/**
 * Company watchlist: read the public job boards companies publish on Greenhouse, Lever and Ashby
 * (their official, public job APIs - no scraping, no login), and rank the jobs for this user without AI.
 */

export type Ats = "greenhouse" | "lever" | "ashby";
export type BoardJob = { ext_id: string; role: string; location: string; url: string; posted_at: string | null; team: string };

const UA = { "User-Agent": "Jobcraft company watchlist (+https://jobcraft-sooty.vercel.app)" };
const get = (url: string) => fetch(url, { headers: UA, signal: AbortSignal.timeout(12000), cache: "no-store" });

/** A careers link -> which board it is: boards.greenhouse.io/acme, jobs.lever.co/acme, jobs.ashbyhq.com/acme... */
export function parseBoard(input: string): { ats: Ats; slug: string } | null {
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(input.trim()) ? input.trim() : `https://${input.trim()}`); } catch { return null; }
  const host = u.hostname.toLowerCase();
  const first = u.pathname.split("/").filter(Boolean)[0];
  if (/(^|\.)greenhouse\.io$/.test(host)) {
    const slug = u.searchParams.get("for") || (host.startsWith("boards-api") ? u.pathname.split("/").filter(Boolean)[2] : first);
    return slug ? { ats: "greenhouse", slug: slug.toLowerCase() } : null;
  }
  if (host === "jobs.lever.co" || host === "jobs.eu.lever.co") return first ? { ats: "lever", slug: first.toLowerCase() } : null;
  if (host === "jobs.ashbyhq.com") return first ? { ats: "ashby", slug: first.toLowerCase() } : null;
  return null;
}

/** Board names to try for a typed company name: "Acme Labs" -> acmelabs, acme-labs, acme. */
export function slugGuesses(name: string): string[] {
  const words = name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return [...new Set([words.join(""), words.join("-"), words[0]])].filter((s) => s.length >= 2);
}

/** The open jobs on a board, or null if the board doesn't exist. */
export async function fetchBoard(ats: Ats, slug: string): Promise<{ name: string | null; jobs: BoardJob[] } | null> {
  try {
    if (ats === "greenhouse") {
      const r = await get(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`);
      if (!r.ok) return null;
      const d = (await r.json()) as { jobs?: { id: number; title: string; absolute_url: string; location?: { name?: string }; first_published?: string; updated_at?: string; company_name?: string; departments?: { name: string }[] }[] };
      const jobs = d.jobs ?? [];
      const meta = await get(`https://boards-api.greenhouse.io/v1/boards/${slug}`).then((x) => (x.ok ? x.json() : null)).catch(() => null) as { name?: string } | null;
      return {
        name: meta?.name ?? jobs[0]?.company_name ?? null,
        jobs: jobs.map((j) => ({ ext_id: String(j.id), role: j.title, location: j.location?.name ?? "", url: j.absolute_url, posted_at: j.first_published ?? j.updated_at ?? null, team: j.departments?.[0]?.name ?? "" })),
      };
    }
    if (ats === "lever") {
      const r = await get(`https://api.lever.co/v0/postings/${slug}?mode=json`);
      if (!r.ok) return null;
      const d = (await r.json()) as { id: string; text: string; hostedUrl: string; createdAt?: number; categories?: { location?: string; team?: string; allLocations?: string[] }; workplaceType?: string }[];
      if (!Array.isArray(d)) return null;
      return {
        name: null,
        jobs: d.map((j) => ({ ext_id: j.id, role: j.text, location: [j.categories?.allLocations?.join(" / ") || j.categories?.location, j.workplaceType === "remote" ? "Remote" : ""].filter(Boolean).join(" · "), url: j.hostedUrl, posted_at: j.createdAt ? new Date(j.createdAt).toISOString() : null, team: j.categories?.team ?? "" })),
      };
    }
    const r = await get(`https://api.ashbyhq.com/posting-api/job-board/${slug}`);
    if (!r.ok) return null;
    const d = (await r.json()) as { jobs?: { id: string; title: string; jobUrl: string; location?: string; secondaryLocations?: { location?: string }[]; isRemote?: boolean; isListed?: boolean; publishedAt?: string; department?: string; team?: string }[] };
    if (!d.jobs) return null;
    return {
      name: null,
      jobs: d.jobs.filter((j) => j.isListed !== false).map((j) => ({
        ext_id: j.id, role: j.title,
        location: [[j.location, ...(j.secondaryLocations ?? []).map((x) => x.location)].filter(Boolean).join(" / "), j.isRemote ? "Remote" : ""].filter(Boolean).join(" · "),
        url: j.jobUrl, posted_at: j.publishedAt ?? null, team: j.department || j.team || "",
      })),
    };
  } catch {
    return null;
  }
}

/** One job's full description (fetched only when the user saves it), as text with **bold** and "• " bullets. */
export async function fetchDescription(ats: Ats, slug: string, ext_id: string): Promise<string> {
  try {
    if (ats === "greenhouse") {
      const r = await get(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs/${ext_id}`);
      if (!r.ok) return "";
      const j = (await r.json()) as { content?: string };
      return htmlToText(decodeEntities(j.content ?? ""));
    }
    if (ats === "lever") {
      const r = await get(`https://api.lever.co/v0/postings/${slug}/${ext_id}`);
      if (!r.ok) return "";
      const j = (await r.json()) as { description?: string; lists?: { text: string; content: string }[]; additional?: string };
      return htmlToText([j.description ?? "", ...(j.lists ?? []).map((l) => `<h3>${l.text}</h3><ul>${l.content}</ul>`), j.additional ?? ""].join("\n"));
    }
    const r = await get(`https://api.ashbyhq.com/posting-api/job-board/${slug}`);
    if (!r.ok) return "";
    const d = (await r.json()) as { jobs?: { id: string; descriptionHtml?: string }[] };
    return htmlToText(d.jobs?.find((j) => j.id === ext_id)?.descriptionHtml ?? "");
  } catch {
    return "";
  }
}

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', mdash: "-", ndash: "-", hellip: "...", bull: "•" };
function decodeEntities(s: string) {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") { const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
    return ENT[e.toLowerCase()] ?? m;
  });
}

/** Job description HTML -> plain text that keeps headings / bold (**) and list items (•), like the extension saves. */
export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<li[^>]*>/gi, "\n• ")
      .replace(/<\/?(strong|b|h[1-6])(\s[^>]*)?>/gi, "**")
      .replace(/<\/?(p|div|ul|ol|section|article|tr|table|header|footer)(\s[^>]*)?>/gi, "\n")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/\*\*(\s*)\*\*/g, "$1")
    .replace(/\*\*\s+([^*\n]+?)\s*\*\*/g, "**$1**")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim()
    .slice(0, 30000);
}

const STOP = new Set(["and", "of", "the", "for", "a", "an", "in", "to", "with", "at", "i", "ii", "iii", "iv", "sr", "jr", "senior", "junior", "lead", "head", "principal", "staff"]);
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w));
const stem = (w: string) => w.slice(0, 5);
const LEVEL = new Set(["manag", "execu", "assoc", "direc", "vp", "offic", "speci", "analy", "consu", "coord", "inter", "repre"]);

/**
 * Free match score (0-100, no AI): how much of the user's target role is in the job title (75)
 * plus whether the job is somewhere they can work - their city, India or remote (25).
 */
export function scoreJob(job: { role: string; location: string; team?: string }, me: { target?: string | null; title?: string | null; city?: string | null }) {
  const want = [...new Set([...words(me.target ?? ""), ...words(me.title ?? "")].map(stem))];
  const have = new Set([...words(job.role), ...words(job.team ?? "")].map(stem));
  // level words ("manager", "executive"...) say less about the job than its field ("operations", "finance")
  const weight = (w: string) => (LEVEL.has(w) ? 0.35 : 1);
  const total = want.reduce((t, w) => t + weight(w), 0);
  const title = total ? want.filter((w) => have.has(w)).reduce((t, w) => t + weight(w), 0) / total : 0;
  const loc = job.location.toLowerCase();
  const city = (me.city ?? "").toLowerCase().split(/[,(]/)[0].trim();
  const place = (city && loc.includes(city)) || /india|remote|anywhere|bengaluru|bangalore|gurgaon|gurugram|delhi|noida|mumbai|pune|hyderabad|chennai/.test(loc) ? 1 : 0;
  return Math.round(75 * title + 25 * place);
}

/** Jobs near the user (their city, India, remote) - the default view. */
export const nearby = (location: string, city?: string | null) => {
  const loc = location.toLowerCase();
  const c = (city ?? "").toLowerCase().split(/[,(]/)[0].trim();
  return (c && loc.includes(c)) || /india|remote|anywhere|bengaluru|bangalore|gurgaon|gurugram|delhi|noida|mumbai|pune|hyderabad|chennai|kolkata|ahmedabad/.test(loc);
};

/** Companies with a public job board and openings in India (checked Dec 2026) - one-click suggestions on Discover. */
export const SUGGESTED: { name: string; ats: Ats; slug: string; group: "india" | "global" }[] = [
  { name: "Paytm", ats: "lever", slug: "paytm", group: "india" },
  { name: "Meesho", ats: "lever", slug: "meesho", group: "india" },
  { name: "CRED", ats: "lever", slug: "cred", group: "india" },
  { name: "Razorpay", ats: "greenhouse", slug: "razorpaysoftwareprivatelimited", group: "india" },
  { name: "Groww", ats: "greenhouse", slug: "groww", group: "india" },
  { name: "Slice", ats: "greenhouse", slug: "slice", group: "india" },
  { name: "InMobi", ats: "greenhouse", slug: "inmobi", group: "india" },
  { name: "Glance", ats: "greenhouse", slug: "glance", group: "india" },
  { name: "Sarvam AI", ats: "ashby", slug: "sarvam", group: "india" },
  { name: "Atlan", ats: "ashby", slug: "atlan", group: "india" },
  { name: "MindTickle", ats: "lever", slug: "mindtickle", group: "india" },
  { name: "SpotDraft", ats: "ashby", slug: "spotdraft", group: "india" },
  { name: "Druva", ats: "greenhouse", slug: "druva", group: "india" },
  { name: "GitLab", ats: "greenhouse", slug: "gitlab", group: "global" },
  { name: "Stripe", ats: "greenhouse", slug: "stripe", group: "global" },
  { name: "Coinbase", ats: "greenhouse", slug: "coinbase", group: "global" },
  { name: "Databricks", ats: "greenhouse", slug: "databricks", group: "global" },
  { name: "Okta", ats: "greenhouse", slug: "okta", group: "global" },
  { name: "Twilio", ats: "greenhouse", slug: "twilio", group: "global" },
  { name: "MongoDB", ats: "greenhouse", slug: "mongodb", group: "global" },
  { name: "Notion", ats: "ashby", slug: "notion", group: "global" },
  { name: "Airbnb", ats: "greenhouse", slug: "airbnb", group: "global" },
];

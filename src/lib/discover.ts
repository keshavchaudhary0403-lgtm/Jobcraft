/**
 * Company job boards: read the public job listings companies publish through their hiring systems
 * (Greenhouse, Lever, Ashby, Workday, SmartRecruiters, Workable, Recruitee - the same public data their own
 * careers pages load) or embed in their careers page for search engines (schema.org JobPosting).
 * No logins, no bot-check workarounds; careers pages are read only where robots.txt allows.
 * Jobs are ranked for each user without AI.
 */

export type Ats = "greenhouse" | "lever" | "ashby" | "workday" | "smartrecruiters" | "workable" | "recruitee" | "careers";
export type BoardJob = { ext_id: string; role: string; location: string; url: string; posted_at: string | null; team: string };

const UA = { "User-Agent": "JobcraftBot/1.0 (+https://jobcraft-sooty.vercel.app; job listings for job seekers)" };
const get = (url: string) => fetch(url, { headers: UA, signal: AbortSignal.timeout(12000), cache: "no-store" });
const post = (url: string, body: unknown) => fetch(url, { method: "POST", headers: { ...UA, "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(12000), cache: "no-store" });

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
  // acme.wd5.myworkdayjobs.com/en-US/External -> "acme|wd5|External"
  if (/\.myworkdayjobs\.com$/.test(host)) {
    const [tenant, wd] = host.split(".");
    const site = u.pathname.split("/").filter(Boolean).find((p) => !/^[a-z]{2}-[A-Z]{2}$/.test(p));
    return site ? { ats: "workday", slug: `${tenant}|${wd}|${site}` } : null;
  }
  if (host === "jobs.smartrecruiters.com" || host === "careers.smartrecruiters.com") return first ? { ats: "smartrecruiters", slug: first } : null;
  if (host === "apply.workable.com") return first ? { ats: "workable", slug: first.toLowerCase() } : null;
  if (/\.recruitee\.com$/.test(host)) return { ats: "recruitee", slug: host.split(".")[0] };
  return null;
}

/** "Posted 3 Days Ago" (Workday) -> a date. */
function postedAgo(s?: string) {
  if (!s) return null;
  const n = /today/i.test(s) ? 0 : /yesterday/i.test(s) ? 1 : Number((s.match(/(\d+)\+?\s*day/i) || [])[1] ?? NaN);
  return Number.isFinite(n) ? new Date(Date.now() - n * 864e5).toISOString() : null;
}

/**
 * May a polite bot read this page? Standard robots.txt rules: the group for "jobcraftbot" if there is one,
 * else "*"; "*" and "$" in patterns; the longest matching rule wins (Allow wins a tie). No robots.txt = allowed.
 */
export async function allowedByRobots(url: string) {
  try {
    const u = new URL(url);
    const r = await get(`${u.origin}/robots.txt`);
    if (!r.ok) return true;
    const groups: { agents: string[]; rules: { allow: boolean; path: string }[] }[] = [];
    let cur: (typeof groups)[number] | null = null;
    let lastWasAgent = false;
    for (const raw of (await r.text()).split(/\r?\n/)) {
      const line = raw.replace(/#.*$/, "").trim();
      const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
      if (!m) continue;
      const key = m[1].toLowerCase(), val = m[2].trim();
      if (key === "user-agent") {
        if (!cur || !lastWasAgent) { cur = { agents: [], rules: [] }; groups.push(cur); }
        cur.agents.push(val.toLowerCase());
        lastWasAgent = true;
      } else if ((key === "allow" || key === "disallow") && cur) {
        lastWasAgent = false;
        if (val) cur.rules.push({ allow: key === "allow", path: val });
      } else lastWasAgent = false;
    }
    const mine = groups.filter((g) => g.agents.some((a) => a !== "*" && "jobcraftbot".includes(a)));
    const rules = (mine.length ? mine : groups.filter((g) => g.agents.includes("*"))).flatMap((g) => g.rules);
    const target = u.pathname + u.search;
    let best: { allow: boolean; len: number } | null = null;
    for (const rule of rules) {
      const re = new RegExp("^" + rule.path.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
      if (!re.test(target)) continue;
      if (!best || rule.path.length > best.len || (rule.path.length === best.len && rule.allow)) best = { allow: rule.allow, len: rule.path.length };
    }
    return best ? best.allow : true;
  } catch {
    return true;
  }
}

type LdJob = { title?: string; url?: string; datePosted?: string; identifier?: { value?: string } | string; jobLocation?: unknown; description?: string; hiringOrganization?: { name?: string } | string; jobLocationType?: string };
/** schema.org JobPosting entries embedded in a careers page (also inside ItemList / @graph). */
function ldJobs(html: string): LdJob[] {
  const out: LdJob[] = [];
  const visit = (x: unknown): void => {
    if (!x || typeof x !== "object") return;
    if (Array.isArray(x)) return x.forEach(visit);
    const o = x as Record<string, unknown>;
    if ([].concat((o["@type"] as never) ?? []).includes("JobPosting" as never)) out.push(o as LdJob);
    if (o["@graph"]) visit(o["@graph"]);
    if (o.itemListElement) visit((o.itemListElement as unknown[]).map((e) => (e as { item?: unknown }).item ?? e));
  };
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { visit(JSON.parse(m[1].trim())); } catch {}
  }
  return out;
}
const ldPlace = (loc: unknown): string => {
  const one = (l: unknown) => {
    const a = (l as { address?: unknown })?.address;
    if (typeof a === "string") return a;
    const x = (a ?? {}) as Record<string, unknown>;
    const s = (v: unknown) => (typeof v === "string" ? v : (v as { name?: string })?.name ?? "");
    return [s(x.addressLocality), s(x.addressRegion) !== s(x.addressLocality) ? s(x.addressRegion) : "", !x.addressLocality ? s(x.addressCountry) : ""].filter(Boolean).join(", ");
  };
  return [].concat((loc as never) ?? []).map(one).filter(Boolean).join(" / ");
};
const idOf = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return `ld${(h >>> 0).toString(36)}`; };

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
    if (ats === "ashby") {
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
    }
    if (ats === "workday") {
      // the public job search the company's own Workday careers site uses (20 per page, first 200 jobs)
      const [tenant, wd, site] = slug.split("|");
      const host = `https://${tenant}.${wd}.myworkdayjobs.com`;
      const api = `${host}/wday/cxs/${tenant}/${site}/jobs`;
      type P = { title: string; externalPath: string; locationsText?: string; postedOn?: string; bulletFields?: string[] };
      const first = await post(api, { appliedFacets: {}, limit: 20, offset: 0, searchText: "" });
      if (!first.ok) return null;
      const d = (await first.json()) as { total?: number; jobPostings?: P[] };
      const all: P[] = [...(d.jobPostings ?? [])];
      const total = Math.min(d.total ?? 0, 200);
      for (let off = 20; off < total; off += 20) {
        const r = await post(api, { appliedFacets: {}, limit: 20, offset: off, searchText: "" }).catch(() => null);
        if (!r?.ok) break;
        all.push(...(((await r.json()) as { jobPostings?: P[] }).jobPostings ?? []));
      }
      return { name: null, jobs: all.map((j) => ({ ext_id: j.externalPath, role: j.title, location: j.locationsText ?? "", url: `${host}/${site}${j.externalPath}`, posted_at: postedAgo(j.postedOn), team: "" })) };
    }
    if (ats === "smartrecruiters") {
      type P = { id: string; name: string; releasedDate?: string; location?: { city?: string; region?: string; country?: string; remote?: boolean }; department?: { label?: string }; company?: { name?: string } };
      const all: P[] = [];
      for (let off = 0; off < 500; off += 100) {
        const r = await get(`https://api.smartrecruiters.com/v1/companies/${slug}/postings?limit=100&offset=${off}`);
        if (!r.ok) { if (!off) return null; break; }
        const d = (await r.json()) as { totalFound?: number; content?: P[] };
        all.push(...(d.content ?? []));
        if ((d.content ?? []).length < 100) break;
      }
      return {
        name: all[0]?.company?.name ?? null,
        jobs: all.map((j) => ({ ext_id: j.id, role: j.name, location: [j.location?.city, j.location?.country?.toUpperCase() === "IN" ? "India" : j.location?.country, j.location?.remote ? "Remote" : ""].filter(Boolean).join(", "), url: `https://jobs.smartrecruiters.com/${slug}/${j.id}`, posted_at: j.releasedDate ?? null, team: j.department?.label ?? "" })),
      };
    }
    if (ats === "workable") {
      const r = await get(`https://apply.workable.com/api/v1/widget/accounts/${slug}`);
      if (!r.ok) return null;
      const d = (await r.json()) as { name?: string; jobs?: { title: string; shortcode: string; url?: string; city?: string; state?: string; country?: string; telecommuting?: boolean; published_on?: string; department?: string }[] };
      if (!d.jobs) return null;
      return { name: d.name ?? null, jobs: d.jobs.map((j) => ({ ext_id: j.shortcode, role: j.title, location: [j.city, j.country, j.telecommuting ? "Remote" : ""].filter(Boolean).join(", "), url: j.url || `https://apply.workable.com/${slug}/j/${j.shortcode}/`, posted_at: j.published_on ?? null, team: j.department ?? "" })) };
    }
    if (ats === "recruitee") {
      const r = await get(`https://${slug}.recruitee.com/api/offers/`);
      if (!r.ok) return null;
      const d = (await r.json()) as { offers?: { id: number; title: string; location?: string; country?: string; careers_url: string; published_at?: string; department?: string; remote?: boolean }[] };
      if (!d.offers) return null;
      return { name: null, jobs: d.offers.map((j) => ({ ext_id: String(j.id), role: j.title, location: [j.location, j.remote ? "Remote" : ""].filter(Boolean).join(" · "), url: j.careers_url, posted_at: j.published_at ?? null, team: j.department ?? "" })) };
    }
    // careers: a company careers page that embeds its jobs for search engines (slug = the page's link)
    if (!(await allowedByRobots(slug))) return null;
    const r = await get(slug);
    if (!r.ok) return null;
    const jobs = ldJobs(await r.text()).filter((j) => j.title);
    const org = jobs[0]?.hiringOrganization;
    return {
      name: (typeof org === "string" ? org : org?.name) ?? null,
      jobs: jobs.map((j, i) => {
        const url = j.url || `${slug}#job-${i}`;
        const id = typeof j.identifier === "string" ? j.identifier : j.identifier?.value;
        return { ext_id: id ? String(id) : idOf(url + j.title), role: j.title!, location: ldPlace(j.jobLocation) || (/TELECOMMUTE/i.test(j.jobLocationType ?? "") ? "Remote" : ""), url, posted_at: j.datePosted ?? null, team: "" };
      }),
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
    if (ats === "ashby") {
      const r = await get(`https://api.ashbyhq.com/posting-api/job-board/${slug}`);
      if (!r.ok) return "";
      const d = (await r.json()) as { jobs?: { id: string; descriptionHtml?: string }[] };
      return htmlToText(d.jobs?.find((j) => j.id === ext_id)?.descriptionHtml ?? "");
    }
    if (ats === "workday") {
      const [tenant, wd, site] = slug.split("|");
      const r = await get(`https://${tenant}.${wd}.myworkdayjobs.com/wday/cxs/${tenant}/${site}${ext_id}`);
      if (!r.ok) return "";
      const j = (await r.json()) as { jobPostingInfo?: { jobDescription?: string } };
      return htmlToText(j.jobPostingInfo?.jobDescription ?? "");
    }
    if (ats === "smartrecruiters") {
      const r = await get(`https://api.smartrecruiters.com/v1/companies/${slug}/postings/${ext_id}`);
      if (!r.ok) return "";
      const j = (await r.json()) as { jobAd?: { sections?: Record<string, { title?: string; text?: string }> } };
      return htmlToText(Object.values(j.jobAd?.sections ?? {}).map((x) => `${x.title ? `<h3>${x.title}</h3>` : ""}${x.text ?? ""}`).join("\n"));
    }
    if (ats === "workable") {
      const r = await get(`https://apply.workable.com/api/v2/accounts/${slug}/jobs/${ext_id}`);
      if (!r.ok) return "";
      const j = (await r.json()) as { description?: string; requirements?: string; benefits?: string };
      return htmlToText([j.description, j.requirements && `<h3>Requirements</h3>${j.requirements}`, j.benefits && `<h3>Benefits</h3>${j.benefits}`].filter(Boolean).join("\n"));
    }
    if (ats === "recruitee") {
      const r = await get(`https://${slug}.recruitee.com/api/offers/`);
      if (!r.ok) return "";
      const d = (await r.json()) as { offers?: { id: number; description?: string; requirements?: string }[] };
      const o = d.offers?.find((x) => String(x.id) === ext_id);
      return htmlToText([o?.description, o?.requirements && `<h3>Requirements</h3>${o.requirements}`].filter(Boolean).join("\n"));
    }
    if (!(await allowedByRobots(slug))) return "";
    const r = await get(slug);
    if (!r.ok) return "";
    const j = ldJobs(await r.text()).find((x, i) => {
      const url = x.url || `${slug}#job-${i}`;
      const id = typeof x.identifier === "string" ? x.identifier : x.identifier?.value;
      return (id ? String(id) : idOf(url + x.title)) === ext_id;
    });
    return htmlToText(decodeEntities(j?.description ?? ""));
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
  // some boards send the HTML itself escaped ("&lt;p&gt;...") - unescape it first
  if (!/<[a-z]/i.test(html) && /&lt;[a-z]/i.test(html)) html = decodeEntities(html);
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

const STOP = new Set(["and", "of", "the", "for", "a", "an", "in", "to", "with", "at", "i", "ii", "iii", "iv", "sr", "jr", "senior", "junior", "principal", "staff"]);
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w));
const stem = (w: string) => w.slice(0, 5);
const LEVEL = new Set(["manag", "execu", "assoc", "direc", "vp", "offic", "speci", "analy", "cnslt", "coord", "inter", "repre", "head", "lead"]);

// seniority: 1 junior, 2 manager / lead, 3 head and above (stems)
const RANK: Record<string, number> = {
  inter: 1, assoc: 1, analy: 1, execu: 1, speci: 1, coord: 1, repre: 1, assis: 1, train: 1, agent: 1,
  manag: 2, lead: 2, cnslt: 2, super: 2,
  head: 3, direc: 3, vp: 3, chief: 3, gm: 3, presi: 3, offic: 3,
};
// words that don't change what the job is (place, shift, team, "global")
const NEUTRAL = new Set(["team", "group", "india", "north", "south", "east", "west", "centr", "zone", "zonal", "regio", "city", "state", "globa", "apac", "emea", "remot", "hybri", "night", "shift", "contr", "urgen", "new", "role", "posit", "level", "grade", "hirin", "openi", "deput", "assis", "manag", "ops"].map(stem));
// "consultant" and "consumer" share a stem - keep them apart; "ops" = "operations"
const SAME: Record<string, string> = { ops: "opera", consultant: "cnslt", consultants: "cnslt", consulting: "cnslt" };

/**
 * Free match score (0-100, no AI), from the job title:
 * - how much of the role the user wants is in it: field words ("operations", "regional") count fully,
 *   level words ("head", "manager") a little;
 * - minus other field words the job adds: "Sales Operations" or "Finance Operations" is a different job
 *   from "Head of Operations";
 * - minus a lower level than the role wanted (an Associate job for a Head);
 * - a job the user can't work at (not their city, India or open remote) loses 40%.
 */
export function scoreJob(job: { role: string; location: string; team?: string }, me: { target?: string | null; title?: string | null; city?: string | null }) {
  const norm = (w: string) => SAME[w] ?? stem(w);
  const jobWords = [...new Set(words(job.role).map(norm))];
  const have = new Set([...jobWords, ...words(job.team ?? "").map(norm)]);
  // level words ("manager", "executive"...) say less about the job than its field ("operations", "finance")
  const weight = (w: string) => (LEVEL.has(w) ? 0.35 : 1);
  const levelOf = (ws: string[]) => Math.max(0, ...ws.map((w) => RANK[w] ?? 0));
  const jobLevel = levelOf(jobWords);
  // only the role part: "Regional Operations Head in co-living / PropTech" -> "Regional Operations Head"
  const role = (t?: string | null) => (t ?? "").split(/\s(?:in|at|for|with)\s|[/(|,]/i)[0];
  const fit = (t?: string | null) => {
    const want = [...new Set(words(role(t)).map(norm))];
    const total = want.reduce((n, w) => n + weight(w), 0);
    if (!total) return 0;
    const covered = want.filter((w) => have.has(w)).reduce((n, w) => n + weight(w), 0) / total;
    if (!covered) return 0;
    // field words in the job title that the wanted role doesn't have
    const extra = jobWords.filter((w) => !want.includes(w) && !LEVEL.has(w) && !RANK[w] && !NEUTRAL.has(w) && !/^\d/.test(w)).length;
    const matched = want.filter((w) => have.has(w) && !LEVEL.has(w)).length || 1;
    const focus = matched / (matched + 0.6 * extra);
    const gap = jobLevel ? levelOf(want) - jobLevel : 0;
    const level = gap >= 2 ? 0.6 : gap === 1 ? 0.85 : 1;
    return covered * focus * level;
  };
  // the better of: the role they want, the role they have
  const title = Math.max(fit(me.target), fit(me.title));
  const place = nearby(job.location.toLowerCase(), me.city) ? 1 : 0;
  return Math.round(100 * title * (place ? 1 : 0.6));
}

/** Jobs near the user (their city, India, remote) - the default view. */
const INDIA = /india|bengaluru|bangalore|gurgaon|gurugram|delhi|noida|mumbai|pune|hyderabad|chennai|kolkata|ahmedabad|jaipur|chandigarh|kochi|indore|coimbatore/;
// a remote job tied to another country ("US-Remote", "Remote - USA", "Tokyo, Japan · Remote") isn't open to someone in India
const ABROAD = /\b(us|usa|u\.s\.|united states|america|canada|uk|united kingdom|england|europe|emea|eu|germany|france|spain|ireland|netherlands|poland|portugal|italy|sweden|switzerland|japan|tokyo|singapore|australia|new zealand|brazil|mexico|latam|argentina|colombia|chile|philippines|indonesia|vietnam|malaysia|thailand|korea|china|hong kong|taiwan|israel|uae|dubai|saudi|africa|nigeria|kenya|egypt|turkey|new york|nyc|san francisco|sf|seattle|chicago|boston|austin|denver|atlanta|toronto|vancouver|london|berlin|paris|amsterdam|dublin|sydney|melbourne|california|texas|florida|washington|massachusetts|virginia|colorado|georgia|illinois|ontario|bay area|pst|est|cst)\b/;
export const nearby = (location: string, city?: string | null) => {
  const loc = location.toLowerCase();
  const c = (city ?? "").toLowerCase().split(/[,(]/)[0].trim();
  if ((c && loc.includes(c)) || INDIA.test(loc)) return true;
  // remote counts only when no other place is named ("Remote", "Anywhere") - "Rome · Remote" is a job in Italy
  if (!/remote|anywhere|worldwide|global/.test(loc) || ABROAD.test(loc)) return false;
  return !loc.replace(/remote|anywhere|worldwide|global|hybrid|work from home|wfh|first|only|[^a-z]/g, "").trim();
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

import { createHash } from "node:crypto";
import { runStructured, type ModelId, type Usage } from "./ai";
import type { BoardJob } from "./discover";

/**
 * Careers pages without a public job feed: the page's text and links are read (by the server, or by the
 * catch-up on the user's Mac with a real browser for pages that build their list in the browser), and a
 * small AI model lists the open positions on it. A page that hasn't changed since the last read isn't re-read.
 */

export type PageLink = { text: string; url: string };

const JOBWORDS = /\b(manager|executive|associate|lead|head|engineer|analyst|officer|specialist|intern|coordinator|director|consultant|designer|developer|apply|opening|vacanc)/gi;

/** Visible text and the links of a careers page (HTML from a fetch or a browser). */
export function pageText(html: string, base: string): { text: string; links: PageLink[] } {
  const links: PageLink[] = [];
  const seen = new Set<string>();
  for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#][^"']*)["'][^>]*>([\s\S]{0,600}?)<\/a>/gi)) {
    let url: string;
    try { url = new URL(m[1], base).href; } catch { continue; }
    const text = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 160);
    if (!/^https?:/.test(url) || seen.has(url) || /facebook|twitter|instagram|youtube|whatsapp|mailto:|tel:/i.test(url)) continue;
    seen.add(url);
    links.push({ text, url });
  }
  const text = html
    .replace(/<(script|style|noscript|svg|head)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr|section|article)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
  return { text: text.slice(0, 16000), links: links.slice(0, 200) };
}

/** Does the text look like it has job openings at all? (a page that's a shell for a browser app doesn't) */
export const looksLikeJobs = (text: string) => text.length >= 500 && (text.match(JOBWORDS) ?? []).length >= 3;

export const pageHash = (text: string) => createHash("sha1").update(text).digest("hex");

/** The cheapest model whose provider has a key - extraction is simple reading. */
export function extractionModel(): ModelId {
  return process.env.OPENAI_API_KEY ? "gpt-6-luna" : "claude-haiku-5-5";
}

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["jobs"],
  properties: {
    jobs: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "location", "url", "team"],
        properties: { title: { type: "string" }, location: { type: ["string", "null"] }, url: { type: ["string", "null"] }, team: { type: ["string", "null"] } },
      },
    },
  },
} as const;

/** The open positions on a careers page, as board jobs. */
export async function extractJobs(company: string, pageUrl: string, page: { text: string; links: PageLink[] }): Promise<{ jobs: BoardJob[]; usage: Usage | null; model: ModelId }> {
  const model = extractionModel();
  const { data, usage } = await runStructured<{ jobs: { title: string; location: string | null; url: string | null; team: string | null }[] }>({
    model,
    name: "careers_jobs",
    schema: SCHEMA,
    effort: "low",
    userId: "jobcraft-crawler",
    instructions: `List the job openings currently advertised on ${company}'s careers page.
Only real open positions (a job title someone can apply for). Ignore employee names and quotes, team descriptions, office or product names, and menu items.
location: city or "Remote" if shown, else null. team: department if shown, else null.
url: the link to that job, copied exactly from the LINKS list; null if none of the links is clearly that job.
If the page shows no open positions, return an empty list.`,
    input: `PAGE: ${pageUrl}\n\n=== PAGE TEXT ===\n${page.text}\n\n=== LINKS ===\n${page.links.map((l) => `${l.text} -> ${l.url}`).join("\n")}`,
  });
  const allowed = new Set(page.links.map((l) => l.url));
  const out: BoardJob[] = [];
  const seen = new Set<string>();
  for (const j of data.jobs ?? []) {
    const title = (j.title ?? "").trim();
    if (!title || title.length > 140) continue;
    const url = j.url && allowed.has(j.url) ? j.url : pageUrl; // never a link the page didn't have
    const id = createHash("sha1").update(`${title}|${url}`).digest("hex").slice(0, 20);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ ext_id: `cp-${id}`, role: title, location: j.location ?? "", url, posted_at: null, team: j.team ?? "" });
  }
  return { jobs: out.slice(0, 300), usage, model };
}

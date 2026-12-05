import type { ModelId } from "./ai";

/** Reading web pages for role search: a job page's text and links, and job description HTML as plain text. */

export type PageLink = { text: string; url: string };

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

/** The cheapest model whose provider has a key - extraction is simple reading. */
export function extractionModel(): ModelId {
  return process.env.OPENAI_API_KEY ? "gpt-6-luna" : "claude-haiku-5-5";
}

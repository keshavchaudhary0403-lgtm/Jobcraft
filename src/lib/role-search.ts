/** Checks for the role search: is a found job's page real, and does it still show that job? */
export const BLOCKS_SERVERS = /(^|\.)(linkedin\.com|naukri\.com|indeed\.[a-z.]+|glassdoor\.[a-z.]+|foundit\.in|monsterindia\.com|shine\.com|iimjobs\.com|hirist\.tech|instahyre\.com|apna\.co)$/i;
const UA = { "User-Agent": "JobcraftBot/1.0 (+https://jobcraft-sooty.vercel.app; job listings for job seekers)" };

export type Check = "verified" | "check" | "closed";

/** "verified" = the page loads and shows the job title; "check" = can't tell from a server (job boards); "closed" = gone. */
export async function checkJob(url: string, title: string): Promise<Check> {
  let host = "";
  try { host = new URL(url).hostname.toLowerCase(); } catch { return "closed"; }
  if (BLOCKS_SERVERS.test(host)) return "check";
  try {
    const r = await fetch(url, { headers: UA, redirect: "follow", signal: AbortSignal.timeout(9000) });
    if (r.status === 404 || r.status === 410) return "closed";
    if (!r.ok) return "check";
    const text = (await r.text()).toLowerCase();
    if (/no longer (available|accepting)|position (has been )?filled|job (has )?expired|this job is closed/.test(text)) return "closed";
    const words = title.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 3);
    const hit = words.filter((w) => text.includes(w)).length;
    return words.length && hit / words.length >= 0.6 ? "verified" : "check";
  } catch {
    return "check";
  }
}

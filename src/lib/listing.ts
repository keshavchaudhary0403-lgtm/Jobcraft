/**
 * Is a saved job's listing still open? Greenhouse, Lever and Ashby have public job APIs (exact answer);
 * other sites: a "page gone" (404 / 410) means closed. LinkedIn, Naukri, Indeed and Glassdoor block servers,
 * so those are checked by the extension when the user opens the job (it reads "No longer accepting applications").
 */
const BLOCKED = /(^|\.)(linkedin\.com|naukri\.com|indeed\.[a-z.]+|glassdoor\.[a-z.]+)$/i;

export type ListingState = "open" | "closed" | "unknown";

async function get(url: string) {
  return fetch(url, { redirect: "follow", signal: AbortSignal.timeout(6000), headers: { "User-Agent": "Jobcraft listing check (+https://jobcraft-sooty.vercel.app)" } });
}

export async function checkListing(raw?: string | null): Promise<ListingState> {
  if (!raw) return "unknown";
  let u: URL;
  try { u = new URL(raw); } catch { return "unknown"; }
  const host = u.hostname.toLowerCase();
  if (BLOCKED.test(host)) return "unknown";
  const parts = u.pathname.split("/").filter(Boolean);
  try {
    // boards.greenhouse.io/{board}/jobs/{id}  ·  job-boards.greenhouse.io/{board}/jobs/{id}
    if (/(^|\.)greenhouse\.io$/.test(host)) {
      const i = parts.indexOf("jobs");
      const board = parts[i - 1], id = parts[i + 1] || u.searchParams.get("gh_jid");
      if (board && id && /^\d+$/.test(id)) {
        const r = await get(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs/${id}`);
        return r.status === 404 ? "closed" : r.ok ? "open" : "unknown";
      }
    }
    // jobs.lever.co/{company}/{uuid}
    if (host === "jobs.lever.co" && parts.length >= 2) {
      const r = await get(`https://api.lever.co/v0/postings/${parts[0]}/${parts[1]}`);
      return r.status === 404 ? "closed" : r.ok ? "open" : "unknown";
    }
    // jobs.ashbyhq.com/{company}/{uuid}
    if (host === "jobs.ashbyhq.com" && parts.length >= 2) {
      const r = await get(`https://api.ashbyhq.com/posting-api/job-board/${parts[0]}`);
      if (!r.ok) return "unknown";
      const j = (await r.json()) as { jobs?: { id: string }[] };
      return (j.jobs ?? []).some((x) => x.id === parts[1]) ? "open" : "closed";
    }
    const r = await get(u.toString());
    return r.status === 404 || r.status === 410 ? "closed" : r.ok ? "open" : "unknown";
  } catch {
    return "unknown";
  }
}

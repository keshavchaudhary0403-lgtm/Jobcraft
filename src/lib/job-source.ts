/** Where a job was added from, read from its saved link (works for every saved job, old or new). */
/** `icon`: the site's own domain, for its real icon (job sites only). */
export type JobSource = { name: string; letter: string; bg: string; fg: string; host: string; icon?: string };

const KNOWN: [RegExp, string, string, string, string][] = [
  [/(^|\.)linkedin\.com$/, "LinkedIn", "#0a66c2", "#fff", "linkedin.com"],
  [/(^|\.)naukri\.com$/, "Naukri", "#ffece0", "#e05a00", "naukri.com"],
  [/(^|\.)indeed\./, "Indeed", "#2557a7", "#fff", "indeed.com"],
  [/(^|\.)glassdoor\./, "Glassdoor", "#0caa41", "#fff", "glassdoor.com"],
  [/(^|\.)(foundit\.in|monsterindia\.com)$/, "Foundit", "#6e00be", "#fff", "foundit.in"],
  [/(^|\.)instahyre\.com$/, "Instahyre", "#e6eef8", "#0a5aa8", "instahyre.com"],
  [/(^|\.)iimjobs\.com$/, "iimjobs", "#e6eef8", "#0a5aa8", "iimjobs.com"],
  [/(^|\.)hirist\./, "Hirist", "#e6eef8", "#0a5aa8", "hirist.tech"],
  [/(^|\.)(wellfound\.com|angel\.co)$/, "Wellfound", "#111", "#fff", "wellfound.com"],
  [/(^|\.)cutshort\.io$/, "Cutshort", "#e6eef8", "#0a5aa8", "cutshort.io"],
  [/(^|\.)greenhouse\.io$/, "Greenhouse", "#e7f7ee", "#1f9d61", "greenhouse.io"],
  [/(^|\.)lever\.co$/, "Lever", "#e6eef8", "#0a5aa8", "lever.co"],
  [/(^|\.)(myworkdayjobs|workday)\.com$/, "Workday", "#e6eef8", "#0a5aa8", "workday.com"],
  [/(^|\.)ashbyhq\.com$/, "Ashby", "#e6eef8", "#0a5aa8", "ashbyhq.com"],
  [/(^|\.)smartrecruiters\.com$/, "SmartRecruiters", "#e6eef8", "#0a5aa8", "smartrecruiters.com"],
  [/(^|\.)workable\.com$/, "Workable", "#e6eef8", "#0a5aa8", "workable.com"],
  [/(^|\.)recruitee\.com$/, "Recruitee", "#e6eef8", "#0a5aa8", "recruitee.com"],
  [/(^|\.)keka\.com$/, "Keka", "#e6eef8", "#0a5aa8", "keka.com"],
];

export function jobSource(url?: string | null): JobSource {
  let host = "";
  try { host = url ? new URL(url).hostname.replace(/^www\./, "").toLowerCase() : ""; } catch {}
  if (!host) return { name: "Added by you", letter: "+", bg: "var(--line-2)", fg: "var(--muted)", host: "" };
  const k = KNOWN.find(([re]) => re.test(host));
  if (k) return { name: k[1], letter: k[1] === "LinkedIn" ? "in" : k[1][0], bg: k[2], fg: k[3], host, icon: k[4] };
  return { name: "Careers page", letter: "↗", bg: "var(--brand-soft)", fg: "var(--brand)", host };
}

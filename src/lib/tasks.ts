/**
 * Structured AI tasks. Each one carries the method from the "Get Hired Faster" prompt library
 * as backend instructions and returns JSON the UI renders as real components.
 * Users never see these prompts.
 */
import type { Application, Profile } from "./types";
import { wrapJd } from "./untrusted";

const CLEAN_RULE = "Field values must be clean text only - never add notes like \"(inferred)\", \"(likely)\" or explanations inside a value.";
const TRUTH_RULE =
  "Only what's true. Never add a skill, tool, number, employer, date, project or claim the candidate can't back up in a real interview. Reframe what's true; never invent. Simple, clear English. No buzzwords. Write like a person, not an AI: never use em dashes or en dashes (use a comma, a full stop or a plain hyphen), no curly quotes, no ellipsis characters.";

const str = { type: "string" } as const;
const nstr = { type: ["string", "null"] } as const;
const arr = (items: object) => ({ type: "array", items });
const obj = (properties: Record<string, object>) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

// ───────────────────────── Types the UI renders ─────────────────────────
export type ParsedResume = {
  resume_text: string;
  full_name: string | null;
  current_title: string | null;
  target_role: string | null;
  experience_years: string | null;
  city: string | null;
  strongest_proof: string | null;
  skills: string[];
  linkedin_url: string | null;
};

export type Analysis = {
  company: string;
  role: string;
  company_type: string | null;
  location: string | null;
  seniority: string | null;
  hiring_contact: string | null;
  summary: string;
  top_skills: {
    skill: string;
    why: string;
    match: "strong" | "partial" | "missing";
    /** Exact words from the resume that show it (null if nothing does). Newer analyses only. */
    evidence?: string | null;
    /** What the resume doesn't show yet (null when strong). */
    gap_note?: string | null;
    /** One concrete, truthful way to show it (null when strong). */
    how_to_show?: string | null;
  }[];
  ats_keywords: string[];
  /** ATS keywords that don't appear on the resume yet. */
  keywords_missing?: string[];
  real_problem: string;
  unwritten_expectations: string[];
  fit_score: number;
  fit_verdict: string;
  fit_reasoning: string;
  gaps: {
    gap: string;
    status: "lacking" | "not_shown" | "unsure";
    explanation: string;
    /** Honest plan to close or handle this gap. */
    how_to_close?: string;
    /** The question that would settle this gap (unsure / missing numbers), else null. */
    question?: string | null;
  }[];
  questions: string[];
  /** Answers this score was based on (added by the server). */
  scored_with?: Record<string, string>;
  /** Score before the latest re-score (added by the server). */
  prev_score?: number;
  /** Likely titles of the person who'd hire for this role (newer analyses). */
  hiring_titles?: string[];
};

export type ResumeResult = {
  resume_markdown: string;
  changes: { change: string; why: string }[];
  missing_numbers: string[];
  /** Candidate's check of each change (index → true/false). Added client-side. */
  verified?: Record<string, boolean>;
  /** Answers this resume was built with (added by the server). */
  used_answers?: Record<string, string>;
};

export type Outreach = { connection_note: string; message: string };
export type DetectedJob = { company: string | null; role: string | null; location: string | null; company_type: string | null };
export type LinkedInResult = { headlines: string[]; about: string; skills: string[] };
export type CoverLetter = { subject: string; letter: string };
export type Referral = { schools: string[]; past_companies: string[]; teams: string[]; ask_alumni: string; ask_ex_colleague: string; ask_team_member: string; follow_up: string };
export type CompanyBrief = {
  one_liner: string;
  snapshot: { founded: string | null; hq: string | null; founders: string[]; ceo: string | null; employees: string | null; presence: string | null; website: string | null };
  business: { what_they_do: string; how_they_make_money: string; customers: string; scale: { label: string; value: string }[] };
  funding: { status: string; total_raised: string | null; valuation: string | null; investors: string[]; rounds: { date: string; round: string; amount: string | null; lead: string | null }[] };
  financials: { year: string; revenue: string | null; profit_loss: string | null; note: string | null }[];
  news: { date: string; headline: string; kind: "funding" | "growth" | "product" | "leadership" | "layoffs" | "legal" | "other"; url: string | null }[];
  ratings: { source: string; score: string; note: string | null }[];
  leadership: { name: string; title: string }[];
  competitors: string[];
  verdict: { stability: "strong" | "steady" | "watch"; growth: "fast" | "steady" | "slow"; culture: "positive" | "mixed" | "negative" | "unknown"; summary: string };
  culture: { signal: string; tone: "positive" | "neutral" | "negative" }[];
  risks: { text: string; severity: "high" | "medium" | "low" }[];
  why_this_role: string;
  talking_points: string[];
  questions_to_ask: string[];
  pay_note: string;
  confidence: "high" | "medium" | "low";
};
export type CareerMap = {
  summary: string;
  strengths: string[];
  roles: { title: string; fit: number; level: string; why: string; salary_band: string; gaps: string[]; next_steps: string[]; search_terms: string[] }[];
};

// ───────────────────────── Schemas ─────────────────────────
export const SCHEMAS = {
  parse_resume: obj({
    resume_text: str,
    full_name: nstr,
    current_title: nstr,
    target_role: nstr,
    experience_years: nstr,
    city: nstr,
    strongest_proof: nstr,
    skills: arr(str),
    linkedin_url: nstr,
  }),
  analysis: obj({
    company: str,
    role: str,
    company_type: nstr,
    location: nstr,
    seniority: nstr,
    hiring_contact: nstr,
    hiring_titles: arr(str),
    summary: str,
    top_skills: arr(obj({ skill: str, why: str, match: { type: "string", enum: ["strong", "partial", "missing"] }, evidence: nstr, gap_note: nstr, how_to_show: nstr })),
    ats_keywords: arr(str),
    keywords_missing: arr(str),
    real_problem: str,
    unwritten_expectations: arr(str),
    fit_score: { type: "integer" },
    fit_verdict: str,
    fit_reasoning: str,
    gaps: arr(obj({ gap: str, status: { type: "string", enum: ["lacking", "not_shown", "unsure"] }, explanation: str, how_to_close: str, question: nstr })),
    questions: arr(str),
  }),
  resume: obj({
    resume_markdown: str,
    changes: arr(obj({ change: str, why: str })),
    missing_numbers: arr(str),
  }),
  outreach: obj({ connection_note: str, message: str }),
  detect_job: obj({ company: nstr, role: nstr, location: nstr, company_type: nstr }),
  linkedin: obj({ headlines: arr(str), about: str, skills: arr(str) }),
  cover_letter: obj({ subject: str, letter: str }),
  referral: obj({ schools: arr(str), past_companies: arr(str), teams: arr(str), ask_alumni: str, ask_ex_colleague: str, ask_team_member: str, follow_up: str }),
  company_brief: obj({
    one_liner: str,
    snapshot: obj({ founded: nstr, hq: nstr, founders: arr(str), ceo: nstr, employees: nstr, presence: nstr, website: nstr }),
    business: obj({ what_they_do: str, how_they_make_money: str, customers: str, scale: arr(obj({ label: str, value: str })) }),
    funding: obj({ status: str, total_raised: nstr, valuation: nstr, investors: arr(str), rounds: arr(obj({ date: str, round: str, amount: nstr, lead: nstr })) }),
    financials: arr(obj({ year: str, revenue: nstr, profit_loss: nstr, note: nstr })),
    news: arr(obj({ date: str, headline: str, kind: { type: "string", enum: ["funding", "growth", "product", "leadership", "layoffs", "legal", "other"] }, url: nstr })),
    ratings: arr(obj({ source: str, score: str, note: nstr })),
    leadership: arr(obj({ name: str, title: str })),
    competitors: arr(str),
    verdict: obj({
      stability: { type: "string", enum: ["strong", "steady", "watch"] },
      growth: { type: "string", enum: ["fast", "steady", "slow"] },
      culture: { type: "string", enum: ["positive", "mixed", "negative", "unknown"] },
      summary: str,
    }),
    culture: arr(obj({ signal: str, tone: { type: "string", enum: ["positive", "neutral", "negative"] } })),
    risks: arr(obj({ text: str, severity: { type: "string", enum: ["high", "medium", "low"] } })),
    why_this_role: str,
    talking_points: arr(str),
    questions_to_ask: arr(str),
    pay_note: str,
    confidence: { type: "string", enum: ["high", "medium", "low"] },
  }),
  career_map: obj({
    summary: str,
    strengths: arr(str),
    roles: arr(obj({ title: str, fit: { type: "integer" }, level: str, why: str, salary_band: str, gaps: arr(str), next_steps: arr(str), search_terms: arr(str) })),
  }),
};

export type TaskName = keyof typeof SCHEMAS;

// ───────────────────────── Context blocks ─────────────────────────
function candidateBlock(p: Profile) {
  return [
    "=== CANDIDATE ===",
    p.full_name && `Name: ${p.full_name}`,
    p.current_title && `Current title: ${p.current_title}`,
    p.target_role && `Target role: ${p.target_role}`,
    p.experience_years && `Experience: ${p.experience_years}`,
    p.city && `City: ${p.city}`,
    p.strongest_proof && `Strongest proof: ${p.strongest_proof}`,
    p.extra_notes && `Other true facts: ${p.extra_notes}`,
    "--- RESUME ---",
    p.master_resume || "(no resume)",
  ]
    .filter(Boolean)
    .join("\n");
}

function jobBlock(a: Application) {
  const confirmed = a.company && a.company !== "New job" ? `Company (confirmed by candidate): ${a.company}` : "";
  const role = a.role && a.role !== "Analysing..." ? `Role (confirmed by candidate): ${a.role}` : "";
  return ["=== JOB DESCRIPTION ===", confirmed, role, a.job_url && `Listing: ${a.job_url}`, wrapJd(a.jd)].filter(Boolean).join("\n");
}

function answersBlock(a: Application) {
  const entries = Object.entries(a.fit_answers ?? {}).filter(([, v]) => v?.trim());
  if (!entries.length) return "";
  return "=== CANDIDATE'S ANSWERS TO EARLIER QUESTIONS (true facts) ===\n" + entries.map(([q, v]) => `Q: ${q}\nA: ${v}`).join("\n\n");
}

// ───────────────────────── Instructions per task ─────────────────────────
export function buildTask(
  task: TaskName,
  ctx: { profile: Profile; app?: Application; extra?: Record<string, string> },
): { instructions: string; input: string } {
  const { profile, app, extra } = ctx;
  switch (task) {
    case "parse_resume":
      return {
        instructions: `Read the resume and fill the fields.
- resume_text: the full resume as clean plain text. Keep every word, number and date exactly. Section headings in CAPS, bullets as "- ". If links are listed with the resume, write those linked words as Markdown links [words](address) - same words, exact address, nothing else linked.
- full_name: the person's name as written, in normal capitalisation ("Priya Sharma", not "PRIYA SHARMA").
- current_title: the job title of the most recent role only, e.g. "Regional Head - North India". No company name.
- target_role: the most likely next role plus industry, e.g. "Digital Marketing Manager in e-commerce / D2C".
- experience_years: total years of full-time work from the dates, written only as "N years" or "N+ years" (e.g. "4 years", "5+ years"). Internships don't count. Null if there are no dates.
- city: the current city only, e.g. "Bengaluru" or "Delhi / NCR". No state, country or pincode.
- linkedin_url: only if a linkedin.com/in/ link is written in the resume; never guess one.
- strongest_proof: the 1-2 strongest results that have real numbers, copied faithfully, one line.
- skills: up to 12 skills or tools actually named in the resume.
Use null when the resume doesn't say. ${TRUTH_RULE}`,
        input: extra?.resume_text ?? "",
      };

    case "detect_job":
      return {
        instructions: `From this job description, pull out the company name, the job title, the location and the company type (startup / MNC / agency / D2C / marketplace...). Use the exact wording from the text. If something is not stated, return null - do not guess. ${CLEAN_RULE}`,
        input: wrapJd(extra?.jd),
      };

    case "analysis":
      return {
        instructions: `You are a senior recruiter at a top hiring firm in India, screening this candidate for a client. First decode the job description, then compare the candidate's resume against it, line by line. Be brutally honest, not flattering - but always specific and useful, so the candidate knows exactly what to do next.
Fill:
- company, role (from the JD; best guess if missing), company_type (startup / MNC / agency / D2C... or null), location, seniority, hiring_contact (the hiring manager or recruiter if the JD names one - e.g. "reports to Ananya Rao, Head of Growth" → "Ananya Rao, Head of Growth"; else null).
- hiring_titles: the 2-3 most likely job titles of the person who would hire for this role at this company (the hiring manager this role reports to, e.g. "Head of Category", "Regional Operations Director") - titles someone could search on LinkedIn. Do not include generic recruiter titles.
- summary: one short line on what this role is.
- top_skills: the 5 most important skills or experiences, ranked by how heavily the JD emphasises them. For each:
  - why: a few words on why it matters for this role.
  - match: "strong" = the resume clearly proves it; "partial" = related experience but not this exactly, or no proof/numbers; "missing" = nothing on the resume shows it.
  - evidence: the exact words from the resume that show it (a short quote, max ~20 words), or null if nothing does. Quote only - never paraphrase or invent.
  - gap_note: for partial/missing, one sentence on precisely what the resume doesn't show yet (e.g. "Shows vendor management, but not selecting or training partners"). null when strong.
  - how_to_show: for partial/missing, one concrete, truthful step - e.g. "If you trained partners at HooLiv, add how many and what changed", or "Lead with your vendor onboarding at X in your summary". Never suggest claiming something unproven. null when strong.
- ats_keywords: the 3 keywords most likely used to filter resumes for this role in an ATS.
- keywords_missing: which of those ats_keywords (exact same text) do NOT appear on the resume today. Empty if all appear.
- real_problem: one short paragraph - what problem is this company really trying to solve with this hire?
- unwritten_expectations: 3 things NOT written in the JD that this company almost certainly expects.
- fit_score: 0-10, honest. fit_verdict: a few words. fit_reasoning: 2-3 sentences a recruiter would tell the candidate directly.
- gaps: the top 3 gaps between what they want and what the resume shows. For each:
  - status: "lacking" = the candidate truly lacks it; "not_shown" = they very likely have it but the resume fails to show it; "unsure" = you can't tell without asking.
  - explanation: one or two sentences on why it's a gap for THIS role.
  - how_to_close: an honest plan. lacking → how to handle it truthfully (bridge with closest real experience, address it in the interview, or a quick way to build it). not_shown → exactly what to add to the resume and where. unsure → what answer would change your view.
  - question: for "unsure" (and "not_shown" when you need numbers), ONE specific question that settles it, under 25 words; else null.
- questions: every question from gaps (same exact text), plus any other you truly need. Keep each under 25 words.
If the candidate already answered questions below, use those answers as true facts: update the score, statuses and evidence accordingly, and don't ask those questions again.
If the company or role is marked "confirmed by candidate", use exactly that.
${CLEAN_RULE} ${TRUTH_RULE}`,
        input: [candidateBlock(profile), jobBlock(app!), answersBlock(app!)].filter(Boolean).join("\n\n"),
      };

    case "resume": {
      const a = app!.analysis as Analysis | null;
      return {
        instructions: `Rewrite the candidate's resume for this specific job. Rules:
1. Do not invent any skill, tool, number, employer, date, or project. Only reframe what is already true.
2. Reorder and rewrite bullet points so the most relevant experience for THIS role comes first.
3. Naturally include these keywords only where genuinely true: ${a?.ats_keywords?.join(", ") || "the JD's key terms"}.
4. Every bullet: action verb + what they did + measurable result. If a number is missing, keep the bullet honest without a number and add a question to missing_numbers asking for it. Never invent numbers.
5. One page, simple formatting, no tables, no graphics, no photo - ATS-safe.
6. Simple, clear English.
resume_markdown: the full resume in Markdown, in EXACTLY this format (the candidate's own CV layout - nothing else):
# FULL NAME
Phone | Email | City
## SUMMARY
Two to three lines on who they are for THIS role, with their strongest real numbers.
## WORK EXPERIENCE
### Company Name || City, Country
Job Title || Mon YYYY - Mon YYYY
- Bullet: action verb + what they did + result. In EVERY bullet put 1-3 key facts in **bold** - the numbers, scale and named results/clients/tools a recruiter scans for (e.g. "**1,200+ accounts**", "**₹2 Cr to ₹5 Cr in 6 months**", "**a named client or tool**"). Never bold a whole sentence.
(repeat "Job Title || dates" + bullets for each role at the same company; a new ### line for each company)
## KEY SKILLS & TOOLS
- **Group name:** skill, skill, skill
## (any other section the candidate's resume has, e.g. INDEPENDENT PROJECTS, CERTIFICATIONS - keep it, in their order)
- **Project or item name** - one line on what it is or did
## EDUCATION
### Institution, City || YYYY - YYYY
Degree, Subject; score
Class XII (Board), School, City - score || YYYY
Keep the candidate's own section order and headings where they have them (e.g. WORK EXPERIENCE). Links: wherever the candidate's resume has a Markdown link [words](address), keep it on the same item in the same form - never change an address and never add a link that isn't in their resume. Rules for the format: " || " separates the left and right side of a line - use it only on those lines. No italics anywhere. Section headings are always ## in capitals. Keep the candidate's own section order and education rows. No tables, no other symbols.
changes: every change you made and why, so the candidate can verify each is true.
missing_numbers: questions for numbers that would make bullets stronger (empty if none).`,
        input: [
          candidateBlock(profile),
          jobBlock(app!),
          answersBlock(app!),
          extra?.numbers && `=== NUMBERS THE CANDIDATE JUST GAVE ===\n${extra.numbers}`,
          extra?.untrue && `=== CHANGES THE CANDIDATE SAYS ARE NOT TRUE - undo or correct each one; never repeat these claims ===\n${extra.untrue}`,
          extra?.fit_one_page &&
            `=== MUST FIT ONE PAGE ===\n${extra.fit_one_page}\nShorten it: keep at most 3-4 bullets for older or less relevant roles, merge overlapping bullets, cut filler words and generic summary lines, keep the summary to 2 lines. Keep every number, keyword and fact that matters for THIS job. Never add anything. List what you cut in changes.`,
        ]
          .filter(Boolean)
          .join("\n\n"),
      };
    }

    case "outreach":
      return {
        instructions: `Write LinkedIn outreach to the person hiring for this role${extra?.contact ? ` (${extra.contact})` : " (hiring manager or recruiter)"}. Goal: short and human - the reader is busy, so every line must earn its place by showing the candidate fits this role.
connection_note: under 200 characters (LinkedIn's free limit), warm and natural, like one professional writing to another. Lead with the WORK the candidate has done that matches this role (what they ran or delivered, e.g. "I've spent 6 years running multi-site property operations and vendor teams") - not their job title. Then a soft reason to connect with this person (their team or the work they lead). NEVER explain what the company does - they work there. No ask for a job, no flattery.
message: 45-70 words, 3 short parts, warm and confident but not pushy:
- why this role caught the candidate's attention, tied to their own experience (one line);
- the 1-2 most relevant things they have actually DONE that match the role's main duties, with real numbers (what they handled and what improved) - experience, not titles;
- a soft, confident close (e.g. "Would you be open to a quick chat about the role?").
Do NOT explain the company's business or its challenges back to them, and don't open with "I'm interested in the X role". NO abstract theory, NO lecturing, NO buzzwords, NO flattery, NO hedging. ${TRUTH_RULE}`,
        input: [
          candidateBlock(profile),
          jobBlock(app!),
          (app!.analysis as Analysis | null)?.real_problem &&
            `=== WHAT THIS ROLE REALLY NEEDS (only to pick the candidate's most relevant result - do not repeat it to them) ===\n${(app!.analysis as Analysis).real_problem}`,
          answersBlock(app!),
        ]
          .filter(Boolean)
          .join("\n\n"),
      };

    case "cover_letter":
      return {
        instructions: `Write a cover letter for this job, from the candidate, in Indian business English.
subject: a short email subject line for sending the application ("Application - <Role> - <Name>").
letter: 200 to 280 words, 4 short paragraphs, no address block or date:
1. why this role at THIS company - one specific thing about their business or the problem in the JD, not flattery;
2. the candidate's strongest real result that maps to the job's main need, with its number;
3. one or two more proofs that cover the next most important requirements;
4. a confident close: notice period / availability if known, and that they would welcome a conversation.
Open with "Dear Hiring Team," unless a hiring contact is named. Sign off with the candidate's name. ${TRUTH_RULE}`,
        input: [
          candidateBlock(profile),
          jobBlock(app!),
          (app!.analysis as Analysis | null)?.real_problem && `=== THE JOB'S REAL PROBLEM (recruiter's read) ===\n${(app!.analysis as Analysis).real_problem}`,
          answersBlock(app!),
          app!.hiring_contact && `Hiring contact: ${app!.hiring_contact}`,
        ]
          .filter(Boolean)
          .join("\n\n"),
      };

    case "referral":
      return {
        instructions: `Help the candidate get a referral at ${app!.company} for the ${app!.role} role.
schools: the colleges / universities in the resume as named on LinkedIn, without the city (e.g. "IIM Lucknow", "Ideal Institute of Technology"), max 3. Empty if none.
past_companies: the candidate's past and current employers from the resume, most recent first, max 4.
teams: 2 or 3 team or function names at ${app!.company} where people who could refer them work (e.g. "Operations", "Supply").
Then short LinkedIn messages (each under 90 words, first person, warm and specific, easy to say yes to):
ask_alumni: to someone from the same college who works at ${app!.company} - mention the shared college, the exact role, one line of the strongest proof, and ask if they would be open to referring or a 10-minute chat. Use [Name] for their name. Write the college's short name if the resume has exactly one college, otherwise use [College].
ask_ex_colleague: to a former colleague now at ${app!.company} - reconnect naturally, then the ask. Use [Name] and [Company we worked at].
ask_team_member: to someone in the relevant team they have never met - lead with genuine interest in their work, a one-line proof, a light ask (advice or referral). Use [Name].
follow_up: a polite nudge 5 days later if there is no reply, under 50 words.
Never beg, never over-flatter. ${TRUTH_RULE}`,
        input: [candidateBlock(profile), jobBlock(app!)].join("\n\n"),
      };

    case "company_brief":
      // shapes the web research (in extra.research) into the brief; see /api/research/company
      return {
        instructions: `Turn the research notes below into a company brief for a candidate applying for the ${app!.role} role at ${app!.company}.
Use ONLY facts in the research notes or the job description. If something is not in them, use null (or an empty list) - never guess numbers, dates or names.
- Money in Indian style where the source is Indian (e.g. "₹480 Cr", "$120M"). Dates as "Mon YYYY" (or "YYYY").
- funding.status: e.g. "Private, venture-backed (Series E)", "Listed on NSE/BSE (Sep 2025)", "Bootstrapped", "Subsidiary of X".
- funding.rounds: newest first, max 8. financials: latest 3 financial years, newest first (revenue and profit/loss as stated, e.g. "Loss ₹120 Cr").
- news: the 6 most important items of the last 18 months, newest first, each with its source url if the notes give one.
- ratings: employee ratings found (AmbitionBox, Glassdoor) with the score as "3.9/5".
- verdict: stability (strong = profitable/listed/well funded; watch = layoffs, losses rising, funding gap), growth, culture - with a 1-2 line summary.
- culture: 3-5 short signals, each tagged positive/neutral/negative. risks: 1-4 honest watch-outs with severity.
- why_this_role: 1-2 lines on why they are hiring for this role now (from the JD and the company's situation).
- talking_points: 3 specific facts the candidate can mention in an interview to show they know the company.
- questions_to_ask: 3 sharp questions for this company and role.
- pay_note: one line on how such companies usually pay this role in India (fixed / variable / ESOPs). No invented numbers.
- confidence: how complete the research was.
Short phrases, not paragraphs. ${CLEAN_RULE} Never use em dashes.`,
        input: [jobBlock(app!), "=== WEB RESEARCH NOTES ===", extra?.research ?? "(no research)"].join("\n\n"),
      };

    case "career_map":
      return {
        instructions: `Map the candidate's realistic next roles from their resume and profile (India job market).
Write to the candidate as "you" (never their name, never "he/she/they"). Keep every item short - it's shown on cards, not read as a report.
summary: ONE sentence, under 25 words - where you stand and the strongest direction.
strengths: 3-4 proof points, each under 9 words, number first when the resume has one (e.g. "₹24 Cr revenue across 4 cities").
roles: 7 or 8 roles they could credibly apply for now or within 6-12 months, best fit first - a spread: 3-4 at their level (different titles recruiters use for what they do), 2 step-ups, 1-2 in an adjacent field, and 1 stretch (fit under 55). Each role a genuinely different job, not the same title reworded. For each:
- title: the job title recruiters use in India job posts;
- fit: 0-100, honest (how ready they are today);
- level: 2-3 words, e.g. "Same level", "Step up", "Adjacent field";
- why: one line under 20 words, tied to real evidence in the resume;
- salary_band: typical fixed CTC range in India for this role at their experience, in LPA (e.g. "₹28-40 LPA"), and the city if it changes things;
- gaps: up to 3 specific gaps, each under 12 words;
- next_steps: up to 3 concrete actions, each under 14 words (a certification, a project to highlight, a story to prepare, a kind of company to target);
- search_terms: 2-3 short job-title keywords to search job sites with.
${TRUTH_RULE}`,
        input: [candidateBlock(profile), extra?.goal ? `=== WHAT THEY WANT NEXT ===\n${extra.goal}` : ""].filter(Boolean).join("\n\n"),
      };

    case "linkedin":
      return {
        instructions: `Rewrite the candidate's LinkedIn for the target role: ${extra?.role || profile.target_role || "their next role"}.
headlines: 3 options, each under 220 characters, leading with the exact terms a recruiter would type to find someone for this role. No buzzwords like "passionate", "dynamic", "results-driven".
about: under 150 words, first person. The first 2 lines must work as a hook on their own (LinkedIn hides the rest). End with what they're looking for. Use line breaks between short paragraphs.
skills: the top 5 skills to add and pin - what recruiters in this field actually search and filter by - only if true from the resume.
${TRUTH_RULE}`,
        input: candidateBlock(profile),
      };
  }
}

// ───────────────────────── Practice insights (from a session) ─────────────────────────
export type InterviewReport = {
  score: number;
  verdict: string;
  strongest: { moment: string; why: string }[];
  weakest: { question: string; why_weak: string; better_answer: string }[];
  next_focus: string;
};
export type OfferCheck = {
  position: "below" | "at" | "above";
  reasoning: string;
  counter_low: string;
  counter_high: string;
  opening_line: string;
  objections: { hr_says: string; you_say: string }[];
};

export const INSIGHT_SCHEMAS = {
  interview_report: obj({
    score: { type: "integer" },
    verdict: str,
    strongest: arr(obj({ moment: str, why: str })),
    weakest: arr(obj({ question: str, why_weak: str, better_answer: str })),
    next_focus: str,
  }),
  offer_check: obj({
    position: { type: "string", enum: ["below", "at", "above"] },
    reasoning: str,
    counter_low: str,
    counter_high: str,
    opening_line: str,
    objections: arr(obj({ hr_says: str, you_say: str })),
  }),
};

export function buildInsight(
  kind: keyof typeof INSIGHT_SCHEMAS,
  ctx: { profile: Profile; app?: Application | null; transcript?: string; offer?: Record<string, string> },
): { instructions: string; input: string } {
  if (kind === "interview_report")
    return {
      instructions: `You were the hiring manager in the mock interview below. The interview is over. Give the candidate honest feedback, in simple English, like a senior interviewer who wants them to get the job:
- score: 0-10 for the interview as a whole. Be honest, not flattering.
- verdict: one short line (e.g. "Strong on results, vague on how").
- strongest: their 2-3 strongest moments - quote or closely paraphrase what they actually said, and why it worked.
- weakest: their weakest answers (2-3). For each: the question, the exact reason it was weak, and what a 9/10 answer would have sounded like - written in the candidate's voice, using ONLY facts from their resume and answers (never invent numbers; say "[your number]" where a number is needed).
- next_focus: the one thing to practise before the real interview.
If the interview is very short, base it on what's there and say so in the verdict. ${TRUTH_RULE}`,
      input: [candidateBlock(ctx.profile), ctx.app?.jd ? jobBlock(ctx.app) : "", "=== INTERVIEW TRANSCRIPT ===", ctx.transcript ?? ""].filter(Boolean).join("\n\n"),
    };
  const o = ctx.offer ?? {};
  return {
    instructions: `You are a salary negotiation coach in India. The candidate has an offer. In simple English:
- position: is the offer below, at, or above the market range they found? Reason it out in reasoning (2-3 sentences), using their market data, current CTC, experience and strongest proof. Treat your own salary knowledge as a rough guide only.
- counter_low / counter_high: a realistic counter range (e.g. "₹10.5 LPA") - not a fantasy number.
- opening_line: the exact first thing they should say to HR when countering - warm, confident, one or two sentences, using their strongest proof.
- objections: the 3 pushbacks HR is most likely to give, each with a short, confident reply (hr_says / you_say).
${TRUTH_RULE}`,
    input: [
      candidateBlock(ctx.profile),
      "=== THE OFFER ===",
      `Role: ${o.role ?? ""}. Company type: ${o.company_type ?? ""}. City: ${o.city ?? ""}.`,
      `Offered CTC: ${o.offered_ctc ?? ""}. Current CTC: ${o.current_ctc ?? ""}. Experience: ${o.experience ?? ""}.`,
      `Market range they found (AmbitionBox/Glassdoor): ${o.market_range ?? ""}.`,
      `Strongest proof: ${o.strongest_proof ?? ""}.`,
    ].join("\n"),
  };
}

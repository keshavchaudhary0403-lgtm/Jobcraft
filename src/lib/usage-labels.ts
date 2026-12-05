// No imports - safe in browser components.

/** What each kind of AI use is called in spending views (admin and the person's own). */
export const SPEND_LABEL: Record<string, string> = {
  analysis: "Match analysis",
  resume: "Tailored resumes",
  outreach: "Outreach",
  linkedin: "LinkedIn",
  chat: "Practice chat",
  voice: "Voice calls",
  interview_report: "Scorecards",
  offer_check: "Offer checks",
  parse_resume: "Resume upload",
  resume_import: "Resume upload",
  detect_job: "Job auto-fill",
  cover_letter: "Cover letters",
  referral: "Referral finder",
  career_map: "Career map",
  company_brief: "Company briefs",
  role_search: "Role search",
  careers_scan: "Careers pages (automatic)",
};

// Distinct hues in a fixed order so no two spend categories look alike (charts in admin and AI usage).
export const PALETTE = ["#0a5aa8", "#ff6700", "#1fae6a", "#ff9f4a", "#7b61ff", "#12b3a8", "#4c9bef", "#f0508c", "#94a3b8"];

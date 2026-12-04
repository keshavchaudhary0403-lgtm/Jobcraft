export type Profile = {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  is_admin: boolean;
  is_active: boolean;
  target_role: string | null;
  experience_years: string | null;
  city: string | null;
  current_ctc: string | null;
  master_resume: string | null;
  strongest_proof: string | null;
  linkedin_url: string | null;
  extra_notes: string | null;
  monthly_limit_inr: number | null;
  current_title: string | null;
  skills: string[] | null;
  linkedin_result: unknown;
  onboarded: boolean;
  ai_mode: "real" | "demo" | "off";
  is_demo: boolean;
  voice_enabled: boolean;
  feature_limits: Partial<Record<string, number>> | null;
  /** Autofill details beyond the profile basics (migration 013). */
  apply_info?: ApplyInfo | null;
  /** Answers to common application questions, reused by autofill (migration 013). */
  saved_answers?: SavedAnswer[] | null;
  /** Career map: realistic next roles (migration 016). */
  career_map?: unknown;
  /** null = app default. */
  ai_model?: string | null;
};

export const STATUSES = ["saved", "applied", "interviewing", "offer", "rejected", "withdrawn"] as const;
export type Status = (typeof STATUSES)[number];

export type Application = {
  id: string;
  user_id: string;
  company: string;
  role: string;
  job_url: string | null;
  jd: string;
  /** Company website (e.g. cure.fit) - used to show the official wordmark. Added in migration 011. */
  company_domain?: string | null;
  /** Public URL of the logo saved from the job page. Added in migration 011. */
  company_logo?: string | null;
  company_type: string | null;
  hiring_contact: string | null;
  status: Status;
  applied_on: string | null;
  /** Date of each stage the user moved the job to (migration 012). */
  stage_dates?: (Partial<Record<Exclude<Status, "saved">, string>> & { followed_up?: string }) | null;
  /** Closed-listing check (migration 013). */
  listing_checked_at?: string | null;
  listing_closed_at?: string | null;
  /** AI-written per job (migration 016): cover letter, referral finder + asks, company brief. */
  cover_letter?: unknown;
  referral?: unknown;
  company_brief?: unknown;
  notes: string | null;
  tailored_resume: string | null;
  location: string | null;
  seniority: string | null;
  analysis: unknown;
  fit_answers: Record<string, string>;
  resume_result: unknown;
  outreach: unknown;
  created_at: string;
  updated_at: string;
};

export type SessionKind = "workspace" | "linkedin" | "interview" | "negotiation";

export type Session = {
  id: string;
  user_id: string;
  application_id: string | null;
  kind: SessionKind;
  title: string | null;
  meta: Record<string, string>;
  created_at: string;
  updated_at: string;
};

export type Message = {
  id: string;
  session_id: string;
  role: "user" | "assistant";
  content: string;
  step: string | null;
  created_at: string;
};

export type ApplyInfo = {
  notice_period?: string;
  expected_ctc?: string;
  portfolio_url?: string;
  github_url?: string;
  /** e.g. "Indian citizen - no sponsorship needed". Left blank = autofill never answers authorization questions. */
  work_authorization?: string;
  relocate?: string;
  /** Days after applying before a follow-up reminder (default 7). */
  follow_up_days?: number;
};
export type SavedAnswer = { q: string; a: string };

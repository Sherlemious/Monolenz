import type { BatchUpdateCreation } from './blocks';
import type { ResumeHeader, ResumeTemplateId } from './resume';
import type { VersionBlockDetail } from './blocks';

export interface AccountInfo {
  id: string;
  email: string;
  email_verified: boolean;
  email_reminders: boolean;
  /** Whether this deployment can send email (verification, resets, reminders). */
  email_available: boolean;
}

export interface CoverLetter {
  id: string;
  title: string;
  body: string;
  resume_id: string | null;
  application_id: string | null;
  created_at: string;
  updated_at: string;
}

/** An entry read from an uploaded resume, not saved yet. */
export interface ImportedEntry extends Pick<BatchUpdateCreation, 'block_type' | 'data'> {
  /** Required fields the file did not contain; the person fills these in before saving. */
  missing: 'start_date'[];
}

export interface ImportDraft {
  profile: { display_name?: string; bio?: string; location?: string; phone?: string };
  entries: ImportedEntry[];
  /** Things found in the file that could not be turned into an entry. */
  skipped: { title: string; reason: string }[];
}

export interface Insights {
  /** Days covered, today included; limited by the plan. */
  days: number;
  daily: { date: string; profile: number; resumes: number }[];
  sources: { source: string; visitors: number }[];
  resumes: { id: string; name: string; visitors: number }[];
}

/** What a visitor of /r/{slug} gets. */
export interface SharedResume {
  template_id: ResumeTemplateId;
  header: ResumeHeader;
  summary: string | null;
  blocks: VersionBlockDetail[];
  show_badge: boolean;
}

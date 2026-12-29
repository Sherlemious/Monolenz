import type { ResumeHeader, ResumeTemplateId, VersionBlockDetail } from '@monolenz/types/entities';

export interface ResumePdfInput {
  templateId: ResumeTemplateId;
  header: ResumeHeader;
  summary?: string | null;
  blocks: VersionBlockDetail[];
}

export interface LetterPdfInput {
  header: ResumeHeader;
  title: string;
  /** Plain text; blank lines separate paragraphs. */
  body: string;
}

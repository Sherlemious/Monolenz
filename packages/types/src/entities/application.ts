export const APPLICATION_STATUSES = ['saved', 'applied', 'interviewing', 'offer', 'rejected', 'withdrawn'] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export interface ApplicationResumeRef {
  id: string;
  name: string;
}

export interface Application {
  id: string;
  profile_id: string;
  company: string;
  role: string;
  status: ApplicationStatus;
  job_url: string | null;
  location: string | null;
  resume_id: string | null;
  resume: ApplicationResumeRef | null;
  applied_on: string | null;
  follow_up_on: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

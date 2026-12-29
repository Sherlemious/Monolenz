import type { Application, ApplicationStatus } from '@monolenz/types/entities';

export const OPEN_STATUSES: ApplicationStatus[] = ['saved', 'applied', 'interviewing', 'offer'];
export const CLOSED_STATUSES: ApplicationStatus[] = ['rejected', 'withdrawn'];

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  saved: 'Saved',
  applied: 'Applied',
  interviewing: 'Interviewing',
  offer: 'Offer',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

export const STATUS_HINTS: Record<ApplicationStatus, string> = {
  saved: 'Roles you want to pursue',
  applied: 'Waiting to hear back',
  interviewing: 'In conversation',
  offer: 'Decisions in front of you',
  rejected: 'Closed by the company',
  withdrawn: 'You stepped away',
};

export const BOARD_STATUSES: ApplicationStatus[] = [...OPEN_STATUSES, ...CLOSED_STATUSES];

/** Top rail on each lane. Closed lanes stay on the board, just quieter. */
export const STATUS_RAIL: Record<ApplicationStatus, string> = {
  saved: 'bg-border-strong',
  applied: 'bg-info',
  interviewing: 'bg-brand',
  offer: 'bg-success',
  rejected: 'bg-danger',
  withdrawn: 'bg-fg-subtle',
};

/**
 * How the search is going, from where each application stands today. Withdrawn
 * ones are left out of the rate: we can't tell whether the company ever replied.
 */
export function summarizeResponses(applications: Pick<Application, 'status'>[]) {
  const count = (...statuses: ApplicationStatus[]) =>
    applications.filter((item) => statuses.includes(item.status)).length;
  const heardBack = count('interviewing', 'offer', 'rejected');
  const sent = heardBack + count('applied');
  return { sent, heardBack, responseRate: sent > 0 ? Math.round((heardBack / sent) * 100) : null };
}

export function isOpenStatus(status: ApplicationStatus) {
  return OPEN_STATUSES.includes(status);
}

export function todayKey(date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function formatDay(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  if (!year || !month || !day) return iso;
  return new Date(year, month - 1, day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** Compact age since a YYYY-MM-DD day: "today", "3d", "2w", "4mo". */
export function formatSince(iso: string, now = new Date()): string {
  const [year, month, day] = iso.split('-').map(Number);
  if (!year || !month || !day) return '';
  const start = new Date(year, month - 1, day);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((today.getTime() - start.getTime()) / 86_400_000);
  if (days <= 0) return 'today';
  if (days < 14) return `${days}d`;
  if (days < 60) return `${Math.floor(days / 7)}w`;
  return `${Math.floor(days / 30)}mo`;
}

export function followUpTone(iso: string | null, status: ApplicationStatus): 'overdue' | 'today' | 'soon' | null {
  if (!iso || !isOpenStatus(status)) return null;
  const today = todayKey();
  if (iso < today) return 'overdue';
  if (iso === today) return 'today';
  const soon = new Date();
  soon.setDate(soon.getDate() + 7);
  if (iso <= todayKey(soon)) return 'soon';
  return null;
}

export function compareFollowUps(a: Application, b: Application): number {
  if (a.follow_up_on && b.follow_up_on) return a.follow_up_on.localeCompare(b.follow_up_on);
  if (a.follow_up_on) return -1;
  if (b.follow_up_on) return 1;
  return b.updated_at.localeCompare(a.updated_at);
}

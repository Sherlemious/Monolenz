import crypto from 'crypto';
import type { Insights } from '@monolenz/types/entities';
import { prisma } from '../../config/prisma';
import { getLimits } from './billing.service';

/** Page views are for people; crawlers and link previews are left out. */
const BOT_PATTERN = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|headless|curl|wget|python|monitor/i;
const DAY_MS = 86_400_000;
const PROFILE = 'profile';

export type VisitTarget = { username: string } | { slug: string };

export interface VisitInput {
  target: VisitTarget;
  referrer?: string;
  ip: string;
  userAgent?: string;
  /** Signed-in visitor, if any: people do not count on their own pages. */
  viewerId?: string;
  /** Our own hostname, which is not a source. */
  host?: string;
}

function dayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/** Only the hostname is kept: a full referrer can carry search terms or private paths. */
export function sourceOf(referrer: string | undefined, host?: string): string | null {
  if (!referrer) return null;
  try {
    const { hostname, protocol } = new URL(referrer);
    if (protocol !== 'http:' && protocol !== 'https:') return null;
    const name = hostname.toLowerCase().replace(/^www\./, '');
    return !name || name === host?.toLowerCase().replace(/^www\./, '') ? null : name.slice(0, 100);
  } catch {
    return null;
  }
}

async function resolveTarget(target: VisitTarget): Promise<{ profileId: string; key: string } | null> {
  if ('slug' in target) {
    const resume = await prisma.resumes.findUnique({ where: { share_slug: target.slug } });
    return resume && { profileId: resume.profile_id, key: resume.id };
  }
  const profile = await prisma.profiles.findFirst({
    where: { username: target.username.toLowerCase(), deleted_at: null },
    select: { id: true },
  });
  return profile && { profileId: profile.id, key: PROFILE };
}

/**
 * Count a visitor once per page and day, without cookies. The address and browser are
 * only used to build a keyed hash that changes daily and per profile, and are not stored.
 */
export async function recordVisit(input: VisitInput): Promise<void> {
  if (!input.userAgent || BOT_PATTERN.test(input.userAgent)) return;
  const target = await resolveTarget(input.target);
  if (!target || target.profileId === input.viewerId) return;

  const day = dayKey();
  const visitor_hash = crypto
    .createHmac('sha256', process.env.AUTH_SECRET ?? '')
    .update(`visit:${day}:${target.profileId}:${input.ip}:${input.userAgent}`)
    .digest('hex');
  await prisma.page_visits.createMany({
    data: {
      profile_id: target.profileId,
      target: target.key,
      day: new Date(day),
      visitor_hash,
      source: sourceOf(input.referrer, input.host),
    },
    skipDuplicates: true,
  });
}

export async function getInsights(userId: string): Promise<Insights> {
  const { insightsDays: days } = await getLimits(userId);
  const today = new Date(dayKey());
  const since = new Date(today.getTime() - (days - 1) * DAY_MS);
  const where = { profile_id: userId, day: { gte: since } };

  const [byDay, bySource, byTarget, resumes] = await Promise.all([
    prisma.page_visits.groupBy({ by: ['day', 'target'], where, _count: { _all: true } }),
    prisma.page_visits.groupBy({ by: ['source'], where, _count: { _all: true } }),
    prisma.page_visits.groupBy({
      by: ['target'],
      where: { ...where, target: { not: PROFILE } },
      _count: { _all: true },
    }),
    prisma.resumes.findMany({ where: { profile_id: userId }, select: { id: true, name: true, share_slug: true } }),
  ]);

  const daily = Array.from({ length: days }, (_, index) => ({
    date: dayKey(new Date(since.getTime() + index * DAY_MS)),
    profile: 0,
    resumes: 0,
  }));
  const byDate = new Map(daily.map((entry) => [entry.date, entry]));
  for (const row of byDay) {
    const entry = byDate.get(dayKey(row.day));
    if (entry) entry[row.target === PROFILE ? 'profile' : 'resumes'] += row._count._all;
  }

  const visitors = new Map(byTarget.map((row) => [row.target, row._count._all]));
  return {
    days,
    daily,
    sources: bySource
      .map((row) => ({ source: row.source ?? 'Direct or unknown', visitors: row._count._all }))
      .sort((a, b) => b.visitors - a.visitors)
      .slice(0, 8),
    resumes: resumes
      .filter((resume) => resume.share_slug || visitors.has(resume.id))
      .map((resume) => ({ id: resume.id, name: resume.name, visitors: visitors.get(resume.id) ?? 0 }))
      .sort((a, b) => b.visitors - a.visitors),
  };
}

/** Visits older than any plan can show are of no use to anyone. */
export async function deleteOldVisits(): Promise<number> {
  const { count } = await prisma.page_visits.deleteMany({
    where: { day: { lt: new Date(Date.now() - 100 * DAY_MS) } },
  });
  return count;
}

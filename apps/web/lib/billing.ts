import type { BillingPrice, Plan } from '@monolenz/types/entities';
import { PLAN_LIMITS } from '@monolenz/types/entities/billing';

export function formatPrice({ amount, currency }: Pick<BillingPrice, 'amount' | 'currency'>): string {
  const format = new Intl.NumberFormat('en', { style: 'currency', currency: currency.toUpperCase() });
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
  return format.format(amount / 10 ** digits).replace(/\.00$/, '');
}

/** What a plan includes, in words, derived from the limits the server enforces. */
export function planFeatures(plan: Plan, aiAvailable: boolean): string[] {
  const limits = PLAN_LIMITS[plan];
  const links = `${limits.sharedResumes} public resume ${limits.sharedResumes === 1 ? 'link' : 'links'}`;
  if (plan === 'free') {
    return [
      'Your profile, public page and version history',
      'Unlimited resumes with PDF export in two templates',
      'Job application tracking',
      ...(aiAvailable ? [`${limits.aiPerMonth} AI actions per month`] : []),
      links,
      `Visitor insights for the last ${limits.insightsDays} days`,
    ];
  }
  return [
    'Everything in Free',
    ...(aiAvailable ? [`${limits.aiPerMonth} AI actions per month: tailoring, cover letters, resume import`] : []),
    'The Modern and Executive templates',
    links,
    `Visitor insights for the last ${limits.insightsDays} days`,
    'Public pages without the Monolenz badge',
  ];
}

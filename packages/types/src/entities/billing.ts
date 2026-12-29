import type { ResumeTemplateId } from './resume';

export type Plan = 'free' | 'pro';
export type BillingInterval = 'month' | 'year';

export interface PlanLimits {
  /** AI actions (tailoring, cover letters, reading an uploaded resume) per calendar month. */
  aiPerMonth: number;
  /** Resumes that can have a public link at the same time. */
  sharedResumes: number;
  /** How far back visitor insights go. */
  insightsDays: number;
  /** May remove "Made with Monolenz" from the public page. */
  hideBadge: boolean;
  /** May use the templates in PRO_TEMPLATE_IDS. */
  proTemplates: boolean;
}

/** The one place that defines what each plan includes. The pricing page is built from it. */
export const PLAN_LIMITS: Record<Plan, PlanLimits> = {
  free: { aiPerMonth: 3, sharedResumes: 1, insightsDays: 7, hideBadge: false, proTemplates: false },
  pro: { aiPerMonth: 100, sharedResumes: 50, insightsDays: 90, hideBadge: true, proTemplates: true },
};

export const PRO_TEMPLATE_IDS: readonly ResumeTemplateId[] = ['modern', 'executive'];

export interface BillingPrice {
  interval: BillingInterval;
  /** In the currency's smallest unit, as Stripe reports it. */
  amount: number;
  currency: string;
}

/** What visitors may know about billing (pricing page). */
export interface BillingOffer {
  /** False until Stripe is set up; everyone then has the Pro limits. */
  enabled: boolean;
  prices: BillingPrice[];
}

export interface BillingSubscription {
  status: string;
  interval: BillingInterval | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
}

export interface BillingOverview extends BillingOffer {
  plan: Plan;
  limits: PlanLimits;
  subscription: BillingSubscription | null;
  /** Whether AI features work in this deployment at all. */
  ai_available: boolean;
  usage: { ai: number; shared_resumes: number };
}

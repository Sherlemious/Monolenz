import { SITE_URL } from '@/lib/site';

/** Kept in this tab only: what someone typed before their page exists. */
export const ONBOARDING_DRAFT_KEY = 'monolenz:onboarding-draft';

export const SITE_HOST = SITE_URL.replace(/^https?:\/\//, '');

/** Carry the address chosen on the landing page through sign-up into onboarding. */
export function rememberUsername(username: string) {
  try {
    const draft = { values: { username }, step: 0, usernameEdited: true };
    window.sessionStorage.setItem(ONBOARDING_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Storage is blocked: onboarding asks for the address again.
  }
}

export function rememberedUsername(): string | null {
  try {
    const username: unknown = JSON.parse(window.sessionStorage.getItem(ONBOARDING_DRAFT_KEY) ?? '{}').values?.username;
    return typeof username === 'string' && username ? username : null;
  } catch {
    return null;
  }
}

import { createApiClientWithTokenProvider } from './common';
export type { ApiClient } from './common';

let leaving = false;

/** The server ended this session (password changed elsewhere, account deleted): drop the cookie and sign in again. */
async function leaveEndedSession() {
  if (leaving) return;
  leaving = true;
  await fetch('/api/auth/session', { method: 'DELETE' }).catch(() => undefined);
  window.location.assign('/login?ended=1');
}

export function createBrowserApiClient(baseInit?: RequestInit) {
  return createApiClientWithTokenProvider(
    async () => {
      const res = await fetch('/api/auth/session', { cache: 'no-store' });
      if (!res.ok) return undefined;
      const data = (await res.json()) as { token?: string };
      return data.token;
    },
    baseInit,
    async (input, init) => {
      const response = await fetch(input, init);
      if (response.status === 401 && new Headers(init?.headers).has('authorization')) void leaveEndedSession();
      return response;
    }
  );
}

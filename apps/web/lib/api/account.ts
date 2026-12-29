import type { AccountInfo, BillingInterval, BillingOverview, Insights } from '@monolenz/types/entities';
import type { ApiResponse } from '@monolenz/types/api';
import type { ApiClient } from './common';

function data<T>(response: ApiResponse<T>): T {
  if (response.data === undefined || response.data === null) throw new Error('The server sent an empty answer');
  return response.data;
}

export function createAccountApi(client: ApiClient) {
  return {
    get: async () => data(await client.get<ApiResponse<AccountInfo>>('/api/v1/auth/account')),
    setReminders: async (email_reminders: boolean) =>
      data(await client.put<ApiResponse<AccountInfo>>('/api/v1/auth/account', { email_reminders })),
    resendVerification: () => client.post('/api/v1/auth/resend-verification'),
    changeEmail: (email: string, password: string) => client.post('/api/v1/auth/change-email', { email, password }),
    signOutEverywhere: () => client.post('/api/v1/auth/sign-out-everywhere'),
    exportData: async () => data(await client.get<ApiResponse<unknown>>('/api/v1/auth/export')),
    setBadgeHidden: (hidden: boolean) => client.put('/api/v1/profiles/me/badge', { hidden }),
    insights: async () => data(await client.get<ApiResponse<Insights>>('/api/v1/insights')),

    billing: async () => data(await client.get<ApiResponse<BillingOverview>>('/api/v1/billing')),
    syncCheckout: async (session_id: string) =>
      data(await client.post<ApiResponse<BillingOverview>>('/api/v1/billing/sync', { session_id })),
    checkoutUrl: async (interval: BillingInterval) =>
      data(await client.post<ApiResponse<{ url: string }>>('/api/v1/billing/checkout', { interval })).url,
    portalUrl: async () => data(await client.post<ApiResponse<{ url: string }>>('/api/v1/billing/portal')).url,
  };
}

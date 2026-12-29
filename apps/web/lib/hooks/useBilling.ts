'use client';

import { useEffect, useState } from 'react';
import type { BillingOverview } from '@monolenz/types/entities';
import { createAccountApi } from '@/lib/api/account';
import type { ApiClient } from '@/lib/api/common';

/** Plan, limits and whether AI works here. Null while loading or when it could not be loaded. */
export function useBilling(client: ApiClient): BillingOverview | null {
  const [billing, setBilling] = useState<BillingOverview | null>(null);
  useEffect(() => {
    let cancelled = false;
    createAccountApi(client)
      .billing()
      .then((overview) => {
        if (!cancelled) setBilling(overview);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [client]);
  return billing;
}

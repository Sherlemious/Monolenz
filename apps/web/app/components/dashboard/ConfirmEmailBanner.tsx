'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import type { AccountInfo } from '@monolenz/types/entities';
import { createAccountApi } from '@/lib/api/account';
import { toastApiError } from '@/lib/api/toast';
import { useApiClient } from '@/lib/hooks/useApiClient';

export function ConfirmEmailBanner() {
  const client = useApiClient();
  const api = useMemo(() => createAccountApi(client), [client]);
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    api.get().then(setAccount, () => undefined);
  }, [api]);

  if (!account?.email_available || account.email_verified) return null;

  async function resend() {
    setSent(true);
    try {
      await api.resendVerification();
      toast.success('Confirmation email sent');
    } catch (err) {
      setSent(false);
      toastApiError(err, 'Could not send the email');
    }
  }

  return (
    <div role='status' className='border-b bg-secondary px-6 py-2 text-[13px] md:px-10'>
      Confirm your email address with the link we sent to {account.email}. AI features start working after that.{' '}
      {!sent && (
        <button type='button' onClick={resend} className='cursor-pointer underline underline-offset-4'>
          Send it again
        </button>
      )}
    </div>
  );
}

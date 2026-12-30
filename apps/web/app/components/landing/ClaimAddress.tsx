'use client';

import { useId, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { createProfileApi } from '@/lib/api/profile';
import { useApiClient } from '@/lib/hooks/useApiClient';
import { rememberUsername } from '@/lib/onboarding-draft';
import { cn } from '@/lib/utils';
import { USERNAME_MAX_LENGTH, validateUsername } from '@/lib/validation/username';

/**
 * Pick a page address before signing up. The address is only taken once the page is created.
 * `host` comes from the server: in the browser it is fixed at build time, and the two may differ.
 */
export function ClaimAddress({ host }: { host: string }) {
  const id = useId();
  const router = useRouter();
  const client = useApiClient();
  const api = useMemo(() => createProfileApi(client), [client]);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!name) {
      router.push('/signup');
      return;
    }
    const invalid = validateUsername(name);
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusy(true);
    try {
      const { available } = await api.checkUsernameAvailability(name);
      if (!available) {
        setError(`${name} is taken. Try another one.`);
        setBusy(false);
        return;
      }
    } catch {
      // The check runs again when the page is created, so it must not stop anyone here.
    }
    rememberUsername(name);
    router.push('/signup');
  }

  return (
    <form onSubmit={submit} noValidate className='w-full max-w-[30rem]'>
      <label htmlFor={id} className='text-sm font-medium'>
        Choose your page address
      </label>
      <div className='mt-2 flex flex-col gap-3'>
        <div className='flex h-12 min-w-0 items-center rounded-md bg-[var(--paper)] px-3.5 text-[15px] text-[var(--paper-ink)] ring-1 ring-border-strong focus-within:ring-2 focus-within:ring-[var(--focus)] has-aria-invalid:ring-2 has-aria-invalid:ring-[var(--error)]'>
          <span className='shrink-0 text-[var(--paper-muted)]'>{host}/</span>
          <input
            id={id}
            value={name}
            onChange={(event) => {
              setName(event.target.value.toLowerCase().replace(/\s+/g, '-'));
              setError(null);
            }}
            maxLength={USERNAME_MAX_LENGTH}
            placeholder='yourname'
            autoComplete='off'
            autoCapitalize='none'
            spellCheck={false}
            aria-invalid={error ? true : undefined}
            aria-describedby={`${id}-note`}
            className='h-full min-w-0 flex-1 bg-transparent font-medium outline-none placeholder:font-normal placeholder:text-[var(--paper-muted)]/70'
          />
        </div>
        <Button type='submit' size='lg' className='h-12 px-6 text-[15px] sm:self-start' disabled={busy}>
          {busy ? 'Checking…' : 'Create my page'}
        </Button>
      </div>
      <p
        id={`${id}-note`}
        role={error ? 'alert' : undefined}
        className={cn('mt-2.5 text-sm', error ? 'font-medium text-[var(--error)]' : 'text-fg-muted')}
      >
        {error ?? 'Free, and no card needed.'}
      </p>
    </form>
  );
}

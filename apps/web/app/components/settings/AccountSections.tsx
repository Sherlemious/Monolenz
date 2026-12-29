'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import type { AccountInfo } from '@monolenz/types/entities';
import { triggerBlobDownload } from '@/app/components/resumes/blockLabels';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { createAccountApi } from '@/lib/api/account';
import type { ApiClient } from '@/lib/api/common';
import { toastApiError } from '@/lib/api/toast';
import { SettingsCard, Toggle } from './SettingsCard';

/** Email address, reminders, sessions and data export. */
export function AccountSections({ client }: { client: ApiClient }) {
  const api = useMemo(() => createAccountApi(client), [client]);
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [failed, setFailed] = useState(false);
  const [changing, setChanging] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    api.get().then(setAccount, () => setFailed(true));
  }, [api]);

  async function run(name: string, action: () => Promise<unknown>, success: string, fallback: string) {
    setBusy(name);
    try {
      await action();
      toast.success(success);
      return true;
    } catch (err) {
      toastApiError(err, fallback);
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function submitEmail(event: FormEvent) {
    event.preventDefault();
    const address = newEmail.trim();
    const sent = await run(
      'email',
      () => api.changeEmail(address, password),
      `Open the link we sent to ${address} to finish`,
      'Could not change your email'
    );
    if (!sent) return;
    setChanging(false);
    setNewEmail('');
    setPassword('');
  }

  async function setReminders(enabled: boolean) {
    if (!account) return;
    setAccount({ ...account, email_reminders: enabled });
    try {
      await api.setReminders(enabled);
    } catch (err) {
      setAccount(account);
      toastApiError(err, 'Could not save this');
    }
  }

  async function download() {
    const file = JSON.stringify(await api.exportData(), null, 2);
    triggerBlobDownload(new Blob([file], { type: 'application/json' }), 'monolenz-data.json');
  }

  const canEmail = Boolean(account?.email_available);

  return (
    <>
      <SettingsCard
        title='Email'
        description={
          <span className='flex flex-wrap items-center gap-2'>
            {account?.email ?? (failed ? 'Could not load your account. Reload the page.' : 'Loading…')}
            {canEmail && (
              <Badge variant={account?.email_verified ? 'success' : 'warning'}>
                {account?.email_verified ? 'Confirmed' : 'Not confirmed'}
              </Badge>
            )}
          </span>
        }
      >
        {canEmail && (
          <div className='space-y-4'>
            <div className='flex flex-wrap gap-2'>
              {!account?.email_verified && (
                <Button
                  variant='outline'
                  size='sm'
                  disabled={busy !== null}
                  onClick={() =>
                    run('verify', api.resendVerification, 'Confirmation email sent', 'Could not send the email')
                  }
                >
                  Send confirmation email
                </Button>
              )}
              {!changing && (
                <Button variant='outline' size='sm' onClick={() => setChanging(true)}>
                  Change email
                </Button>
              )}
            </div>
            {changing && (
              <form className='space-y-4' onSubmit={submitEmail}>
                <div className='space-y-1.5'>
                  <Label htmlFor='new-email'>New email address</Label>
                  <Input
                    id='new-email'
                    type='email'
                    autoComplete='email'
                    value={newEmail}
                    onChange={(event) => setNewEmail(event.target.value)}
                    required
                  />
                </div>
                <div className='space-y-1.5'>
                  <Label htmlFor='email-password'>Your password</Label>
                  <PasswordInput
                    id='email-password'
                    autoComplete='current-password'
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                </div>
                <div className='flex gap-2'>
                  <Button type='submit' disabled={busy !== null}>
                    {busy === 'email' ? 'Sending…' : 'Send confirmation link'}
                  </Button>
                  <Button type='button' variant='ghost' onClick={() => setChanging(false)}>
                    Cancel
                  </Button>
                </div>
              </form>
            )}
            {account && (
              <Toggle
                label='Email me when a follow-up is due'
                hint='One message in the morning, only on days when you planned one.'
                checked={account.email_reminders}
                onChange={setReminders}
              />
            )}
          </div>
        )}
      </SettingsCard>

      <SettingsCard
        title='Other devices'
        description='Lost a device, or signed in on someone else’s? End every session except this one.'
      >
        <Button
          variant='outline'
          disabled={busy !== null}
          onClick={() =>
            run(
              'sessions',
              api.signOutEverywhere,
              'Signed out on every other device',
              'Could not sign out other devices'
            )
          }
        >
          Sign out everywhere else
        </Button>
      </SettingsCard>

      <SettingsCard
        title='Your data'
        description='Everything you have entered, including hidden entries and older versions, as one JSON file.'
      >
        <Button
          variant='outline'
          disabled={busy !== null}
          onClick={() => run('export', download, 'Download started', 'Could not export your data')}
        >
          {busy === 'export' ? 'Preparing…' : 'Download my data'}
        </Button>
      </SettingsCard>
    </>
  );
}

'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/app/components/dashboard/PageHeader';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { useApiClient } from '@/lib/hooks/useApiClient';
import { describeApiError } from '@/lib/api/common';
import { signOut } from '@/app/actions/auth';

export default function SettingsPage() {
  const client = useApiClient();
  const [email, setEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/session', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { user?: { email?: string } } | null) => {
        if (!cancelled) setEmail(data?.user?.email ?? '');
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }
    setSaving(true);
    try {
      await client.post('/api/v1/auth/change-password', {
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password updated');
    } catch (err) {
      toast.error(describeApiError(err, 'Could not update password').message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (deleteConfirm.trim().toLowerCase() !== 'delete') {
      toast.error('Type delete to confirm');
      return;
    }
    setDeleting(true);
    try {
      await client.post('/api/v1/auth/delete-account', { password: deletePassword });
      toast.success('Account deleted');
      await signOut();
    } catch (err) {
      toast.error(describeApiError(err, 'Could not delete account').message);
      setDeleting(false);
    }
  }

  return (
    <div className='h-full overflow-y-auto'>
      <PageHeader title='Account' description='The email you sign in with, and the password that protects it.' />

      <div className='px-6 md:px-10 pb-12 max-w-xl space-y-8'>
        <section className='rounded-xl border bg-card p-5'>
          <h2 className='text-sm font-semibold'>Email</h2>
          <p className='mt-1 text-[13px] text-muted-foreground'>{email || 'Loading…'}</p>
        </section>

        <section className='rounded-xl border bg-card p-5'>
          <h2 className='text-sm font-semibold'>Change password</h2>
          <p className='mt-1 text-[13px] text-muted-foreground'>
            Use at least 8 characters, with upper and lower case, a number, and a symbol.
          </p>
          <form className='mt-4 space-y-4' onSubmit={handleSubmit}>
            <div className='space-y-1.5'>
              <Label htmlFor='current-password'>Current password</Label>
              <Input
                id='current-password'
                type='password'
                autoComplete='current-password'
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                required
              />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='new-password'>New password</Label>
              <Input
                id='new-password'
                type='password'
                autoComplete='new-password'
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                required
                minLength={8}
              />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='confirm-password'>Confirm new password</Label>
              <Input
                id='confirm-password'
                type='password'
                autoComplete='new-password'
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
                minLength={8}
              />
            </div>
            <Button type='submit' disabled={saving}>
              {saving ? 'Updating…' : 'Update password'}
            </Button>
          </form>
        </section>

        <section className='rounded-xl border border-danger-border bg-card p-5'>
          <h2 className='text-sm font-semibold'>Delete account</h2>
          <p className='mt-1 text-[13px] text-muted-foreground'>
            This removes your profile, resumes, applications, and history. It cannot be undone.
          </p>
          <form className='mt-4 space-y-4' onSubmit={handleDelete}>
            <div className='space-y-1.5'>
              <Label htmlFor='delete-password'>Password</Label>
              <Input
                id='delete-password'
                type='password'
                autoComplete='current-password'
                value={deletePassword}
                onChange={(event) => setDeletePassword(event.target.value)}
                required
              />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='delete-confirm'>Type delete to confirm</Label>
              <Input
                id='delete-confirm'
                value={deleteConfirm}
                onChange={(event) => setDeleteConfirm(event.target.value)}
                autoComplete='off'
                required
              />
            </div>
            <Button type='submit' variant='destructive' disabled={deleting || saving}>
              {deleting ? 'Deleting…' : 'Delete account'}
            </Button>
          </form>
        </section>
      </div>
    </div>
  );
}

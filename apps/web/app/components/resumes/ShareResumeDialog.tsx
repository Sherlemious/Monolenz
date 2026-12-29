'use client';

import { useEffect, useState } from 'react';
import { Check, Copy, Link2 } from 'lucide-react';
import { toast } from 'sonner';
import type { ResumeApi } from '@/lib/api/resumes';
import { toastApiError } from '@/lib/api/toast';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

export function ShareResumeDialog({
  resumeId,
  slug,
  resumeApi,
  onChange,
}: {
  resumeId: string;
  slug: string | null;
  resumeApi: ResumeApi;
  onChange: (slug: string | null) => void;
}) {
  const [origin, setOrigin] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => setOrigin(window.location.origin), []);
  const url = `${origin}/r/${slug}`;

  async function setShared(enabled: boolean) {
    setBusy(true);
    try {
      onChange(await resumeApi.setShared(resumeId, enabled));
      if (!enabled) toast.success('The link no longer works');
    } catch (err) {
      toastApiError(err, 'Could not change the link');
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Could not copy the link');
    }
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant='outline'>
          <Link2 className='size-4' />
          {slug ? 'Shared' : 'Share'}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share this resume</DialogTitle>
          <DialogDescription>
            Anyone with the link can read and download the saved version, including your contact details. Search engines
            are told not to list it, and its name here stays private.
          </DialogDescription>
        </DialogHeader>
        {slug ? (
          <div className='space-y-4'>
            <div className='flex gap-2'>
              <Input readOnly value={url} aria-label='Public link' onFocus={(event) => event.target.select()} />
              <Button onClick={copy}>
                {copied ? <Check className='size-4' /> : <Copy className='size-4' />}
                {copied ? 'Copied' : 'Copy'}
              </Button>
            </div>
            <div className='flex flex-wrap gap-2'>
              <Button variant='outline' size='sm' asChild>
                <a href={url} target='_blank' rel='noopener noreferrer'>
                  Open
                </a>
              </Button>
              <Button variant='ghost' size='sm' onClick={() => setShared(false)} disabled={busy}>
                Turn off the link
              </Button>
            </div>
          </div>
        ) : (
          <Button onClick={() => setShared(true)} disabled={busy}>
            {busy ? 'Creating…' : 'Create a public link'}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}

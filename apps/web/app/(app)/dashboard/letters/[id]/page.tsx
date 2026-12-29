'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Copy, Download, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { CoverLetter } from '@monolenz/types/entities';
import { PageHeader } from '@/app/components/dashboard/PageHeader';
import { triggerBlobDownload } from '@/app/components/resumes/blockLabels';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { createCoverLetterApi } from '@/lib/api/cover-letters';
import { toastApiError } from '@/lib/api/toast';
import { useApiClient } from '@/lib/hooks/useApiClient';

export default function LetterPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const client = useApiClient();
  const api = useMemo(() => createCoverLetterApi(client), [client]);
  const [saved, setSaved] = useState<CoverLetter | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api.get(id).then(
      (letter) => {
        if (cancelled) return;
        setSaved(letter);
        setTitle(letter.title);
        setBody(letter.body);
      },
      (err) => {
        if (cancelled) return;
        toastApiError(err, 'Could not load this letter');
        router.replace('/dashboard/letters');
      }
    );
    return () => {
      cancelled = true;
    };
  }, [api, id, router]);

  const dirty = saved !== null && (title !== saved.title || body !== saved.body);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  async function save() {
    const letter = await api.update(id, { title: title.trim() || 'Untitled letter', body });
    setSaved(letter);
    setTitle(letter.title);
  }

  async function run(action: () => Promise<unknown>, fallback: string) {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      toastApiError(err, fallback);
    } finally {
      setBusy(false);
    }
  }

  if (!saved) return <p className='p-10 text-sm text-muted-foreground'>Loading…</p>;
  const words = body.trim() ? body.trim().split(/\s+/).length : 0;

  return (
    <div className='h-full overflow-y-auto'>
      <PageHeader
        title={title.trim() || 'Untitled letter'}
        maxWidth='max-w-3xl'
        eyebrow={
          <Link href='/dashboard/letters' className='inline-flex items-center gap-1 hover:text-foreground'>
            <ArrowLeft className='size-3.5' /> Cover letters
          </Link>
        }
        actions={
          <>
            <Button
              variant='outline'
              disabled={busy || !dirty}
              onClick={() =>
                run(async () => {
                  await save();
                  toast.success('Letter saved');
                }, 'Could not save the letter')
              }
            >
              <Save className='size-4' />
              {dirty ? 'Save' : 'Saved'}
            </Button>
            <Button
              disabled={busy || !body.trim()}
              onClick={() =>
                run(async () => {
                  if (dirty) await save();
                  const { blob, filename } = await api.downloadPdf(id);
                  triggerBlobDownload(blob, filename);
                }, 'Could not download the PDF')
              }
            >
              <Download className='size-4' />
              PDF
            </Button>
          </>
        }
      />
      <div className='max-w-3xl space-y-4 px-6 pb-12 md:px-10'>
        <div className='space-y-1.5'>
          <Label htmlFor='letter-title'>Title (only you see this)</Label>
          <Input id='letter-title' value={title} maxLength={255} onChange={(event) => setTitle(event.target.value)} />
        </div>
        <div className='space-y-1.5'>
          <Label htmlFor='letter-body'>Letter</Label>
          <Textarea
            id='letter-body'
            value={body}
            maxLength={20_000}
            onChange={(event) => setBody(event.target.value)}
            className='min-h-[460px] leading-relaxed'
          />
          <p className='text-[12px] text-muted-foreground'>
            {words} {words === 1 ? 'word' : 'words'}. Your name and contact details are added at the top of the PDF.
          </p>
        </div>
        <div className='flex flex-wrap gap-2'>
          <Button
            variant='ghost'
            size='sm'
            onClick={() =>
              navigator.clipboard.writeText(body).then(
                () => toast.success('Copied'),
                () => toast.error('Could not copy the letter')
              )
            }
          >
            <Copy className='size-3.5' />
            Copy text
          </Button>
          <Button
            variant='ghost'
            size='sm'
            disabled={busy}
            onClick={() => {
              if (!window.confirm(`Delete “${saved.title}”? This cannot be undone.`)) return;
              void run(async () => {
                await api.delete(id);
                router.replace('/dashboard/letters');
              }, 'Could not delete the letter');
            }}
          >
            <Trash2 className='size-3.5' />
            Delete
          </Button>
        </div>
      </div>
    </div>
  );
}

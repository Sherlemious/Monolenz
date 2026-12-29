'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Mail, Plus, Sparkles } from 'lucide-react';
import type { Application, CoverLetter, Resume } from '@monolenz/types/entities';
import { PageHeader } from '@/app/components/dashboard/PageHeader';
import { GenerateLetterDialog } from '@/app/components/letters/GenerateLetterDialog';
import { Button } from '@/components/ui/button';
import { createApplicationApi } from '@/lib/api/applications';
import { createCoverLetterApi } from '@/lib/api/cover-letters';
import { createResumeApi } from '@/lib/api/resumes';
import { toastApiError } from '@/lib/api/toast';
import { useApiClient } from '@/lib/hooks/useApiClient';
import { useBilling } from '@/lib/hooks/useBilling';

export default function LettersPage() {
  return (
    <Suspense fallback={null}>
      <Letters />
    </Suspense>
  );
}

function Letters() {
  const router = useRouter();
  const requestedResume = useSearchParams().get('resume');
  const client = useApiClient();
  const billing = useBilling(client);
  const letterApi = useMemo(() => createCoverLetterApi(client), [client]);
  const [letters, setLetters] = useState<CoverLetter[] | null>(null);
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [creating, setCreating] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(Boolean(requestedResume));

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      letterApi.list(),
      createResumeApi(client)
        .list()
        .catch(() => []),
      createApplicationApi(client)
        .list()
        .catch(() => []),
    ])
      .then(([letterList, resumeList, applicationList]) => {
        if (cancelled) return;
        setLetters(letterList);
        setResumes(resumeList);
        setApplications(applicationList);
      })
      .catch((err) => {
        if (cancelled) return;
        toastApiError(err, 'Could not load your cover letters');
        setLetters([]);
      });
    return () => {
      cancelled = true;
    };
  }, [client, letterApi]);

  async function createEmpty() {
    setCreating(true);
    try {
      const letter = await letterApi.create({ title: 'Untitled letter', body: '' });
      router.push(`/dashboard/letters/${letter.id}`);
    } catch (err) {
      toastApiError(err, 'Could not create a letter');
      setCreating(false);
    }
  }

  const aiAvailable = billing?.ai_available ?? false;

  return (
    <div className='h-full overflow-y-auto'>
      <PageHeader
        title='Cover letters'
        maxWidth='max-w-5xl'
        description={
          aiAvailable
            ? 'Get a first draft from a resume and a job post, then make it yours.'
            : 'Write letters with the same header as your resume, and download them as PDF.'
        }
        actions={
          <>
            <Button variant='outline' onClick={createEmpty} disabled={creating}>
              <Plus className='size-4' />
              Empty letter
            </Button>
            {aiAvailable && (
              <Button onClick={() => setDialogOpen(true)} disabled={letters === null}>
                <Sparkles className='size-4' />
                Draft with AI
              </Button>
            )}
          </>
        }
      />
      <div className='max-w-5xl px-6 pb-12 md:px-10'>
        {letters === null ? (
          <p className='text-sm text-muted-foreground'>Loading…</p>
        ) : letters.length === 0 ? (
          <div className='flex flex-col items-center rounded-xl border border-dashed px-6 py-16 text-center'>
            <Mail className='size-5 text-muted-foreground' aria-hidden />
            <h2 className='mt-3 text-base font-semibold'>No letters yet</h2>
            <p className='mt-1 max-w-md text-sm text-muted-foreground'>
              Keep each letter next to the resume and application it belongs to.
            </p>
          </div>
        ) : (
          <ul className='space-y-3'>
            {letters.map((letter) => (
              <li key={letter.id}>
                <Link
                  href={`/dashboard/letters/${letter.id}`}
                  className='block rounded-xl border bg-card p-4 transition-colors hover:border-border-strong'
                >
                  <h2 className='truncate text-sm font-semibold'>{letter.title}</h2>
                  <p className='mt-1 line-clamp-2 text-[13px] text-muted-foreground'>{letter.body || 'Empty'}</p>
                  <p className='mt-2 text-xs text-muted-foreground'>
                    Updated {new Date(letter.updated_at).toLocaleDateString()}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      {aiAvailable && letters !== null && (
        <GenerateLetterDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          initialResumeId={requestedResume}
          resumes={resumes}
          applications={applications}
          onGenerate={async (input) => {
            const letter = await letterApi.generate(input);
            router.push(`/dashboard/letters/${letter.id}`);
          }}
        />
      )}
    </div>
  );
}

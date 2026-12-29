'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { Application, Resume } from '@monolenz/types/entities';
import type { CoverLetterGenerateInput } from '@monolenz/types/validation/workspace-schemas';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toastApiError } from '@/lib/api/toast';

const TONES = [
  { id: 'warm', label: 'Warm' },
  { id: 'formal', label: 'Formal' },
  { id: 'direct', label: 'Direct' },
] as const;

const selectClass =
  'h-9 w-full rounded-md border border-border bg-surface px-3 text-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-foreground/[0.07]';

export function GenerateLetterDialog({
  open,
  onOpenChange,
  initialResumeId,
  resumes,
  applications,
  onGenerate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialResumeId: string | null;
  resumes: Resume[];
  applications: Application[];
  onGenerate: (input: CoverLetterGenerateInput) => Promise<void>;
}) {
  const [resumeId, setResumeId] = useState(
    resumes.find((resume) => resume.id === initialResumeId)?.id ?? resumes[0]?.id ?? ''
  );
  const [applicationId, setApplicationId] = useState('');
  const [tone, setTone] = useState<(typeof TONES)[number]['id']>('warm');
  const [job, setJob] = useState('');
  const [busy, setBusy] = useState(false);
  const ready = Boolean(resumeId) && job.trim().length >= 200;

  async function generate() {
    setBusy(true);
    try {
      await onGenerate({
        resume_id: resumeId,
        application_id: applicationId || null,
        tone,
        job_description: job.trim(),
      });
    } catch (err) {
      toastApiError(err, 'Could not write the letter');
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className='sm:max-w-xl max-h-[85vh] overflow-y-auto'>
        <DialogHeader>
          <DialogTitle>Draft a cover letter</DialogTitle>
          <DialogDescription>
            Written only from what your resume says. Read it before you send it: it is a draft, not a finished letter.
          </DialogDescription>
        </DialogHeader>
        {resumes.length === 0 ? (
          <p className='text-sm'>
            Create a resume first.{' '}
            <Link href='/dashboard/resumes' className='underline'>
              Go to resumes
            </Link>
          </p>
        ) : (
          <div className='space-y-4'>
            <div className='grid gap-4 sm:grid-cols-2'>
              <div className='space-y-1.5'>
                <Label htmlFor='letter-resume'>Resume</Label>
                <select
                  id='letter-resume'
                  className={selectClass}
                  value={resumeId}
                  onChange={(event) => setResumeId(event.target.value)}
                >
                  {resumes.map((resume) => (
                    <option key={resume.id} value={resume.id}>
                      {resume.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className='space-y-1.5'>
                <Label htmlFor='letter-tone'>Tone</Label>
                <select
                  id='letter-tone'
                  className={selectClass}
                  value={tone}
                  onChange={(event) => setTone(event.target.value as typeof tone)}
                >
                  {TONES.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {applications.length > 0 && (
              <div className='space-y-1.5'>
                <Label htmlFor='letter-application'>Application (optional)</Label>
                <select
                  id='letter-application'
                  className={selectClass}
                  value={applicationId}
                  onChange={(event) => setApplicationId(event.target.value)}
                >
                  <option value=''>None</option>
                  {applications.map((application) => (
                    <option key={application.id} value={application.id}>
                      {application.role} · {application.company}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className='space-y-1.5'>
              <Label htmlFor='letter-job'>Job description</Label>
              <Textarea
                id='letter-job'
                value={job}
                onChange={(event) => setJob(event.target.value)}
                maxLength={12_000}
                placeholder='Paste the full job post here…'
                className='min-h-[180px] max-h-[300px]'
              />
              <p className='text-[11px] text-muted-foreground'>
                {job.trim().length.toLocaleString('en')} / 12,000 characters (200 minimum)
              </p>
            </div>
          </div>
        )}
        <DialogFooter>
          <Button onClick={generate} disabled={!ready || busy}>
            {busy ? 'Writing… this takes a few seconds' : 'Write a draft'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

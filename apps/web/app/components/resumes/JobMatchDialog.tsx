'use client';

import { useMemo, useState } from 'react';
import { ListChecks } from 'lucide-react';
import type { VersionBlockDetail } from '@monolenz/types/entities';
import { matchJob } from '@/lib/resume/job-match';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

export function JobMatchDialog({
  summary,
  blocks,
  catalog,
}: {
  summary: string;
  blocks: VersionBlockDetail[];
  catalog: VersionBlockDetail[];
}) {
  const [job, setJob] = useState('');
  const match = useMemo(
    () => (job.trim().length >= 40 ? matchJob(job, { summary, blocks }, catalog) : null),
    [job, summary, blocks, catalog]
  );
  const nothing = match && !match.covered.length && !match.addable.length && !match.missing.length;

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant='outline'>
          <ListChecks className='size-4' />
          Check keywords
        </Button>
      </DialogTrigger>
      <DialogContent className='sm:max-w-xl max-h-[85vh] overflow-y-auto'>
        <DialogHeader>
          <DialogTitle>Check keywords against a job</DialogTitle>
          <DialogDescription>
            Compares the skills a job post names with what your resume says, word for word. Nothing leaves your browser.
          </DialogDescription>
        </DialogHeader>
        <div className='space-y-1.5'>
          <Label htmlFor='match-job'>Job description</Label>
          <Textarea
            id='match-job'
            value={job}
            onChange={(event) => setJob(event.target.value)}
            placeholder='Paste the job post here…'
            className='min-h-[140px] max-h-[240px]'
          />
        </div>
        <div aria-live='polite' className='space-y-4'>
          {nothing && <p className='text-[13px] text-muted-foreground'>No skill we recognize is named in this text.</p>}
          {match && !nothing && (
            <>
              <Terms
                title='In your profile, but not on this resume'
                hint='Consider adding the entries that mention these.'
                terms={match.addable}
                variant='warning'
              />
              <Terms title='On this resume' terms={match.covered} variant='success' />
              <Terms
                title='Not in your profile'
                hint='Add them only if they are true for you.'
                terms={match.missing}
                variant='outline'
              />
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Terms({
  title,
  hint,
  terms,
  variant,
}: {
  title: string;
  hint?: string;
  terms: string[];
  variant: 'success' | 'warning' | 'outline';
}) {
  if (terms.length === 0) return null;
  return (
    <section>
      <h3 className='text-[13px] font-semibold'>
        {title} ({terms.length})
      </h3>
      {hint && <p className='text-[12px] text-muted-foreground'>{hint}</p>}
      <ul className='mt-2 flex flex-wrap gap-1.5'>
        {terms.map((term) => (
          <li key={term}>
            <Badge variant={variant}>{term}</Badge>
          </li>
        ))}
      </ul>
    </section>
  );
}

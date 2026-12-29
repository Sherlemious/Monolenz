'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Upload } from 'lucide-react';
import { toast } from 'sonner';
import type { BatchUpdateCreation, ImportDraft, Profile, VersionBlockDetail } from '@monolenz/types/entities';
import type { ApiResponse } from '@monolenz/types/api';
import { PageHeader } from '@/app/components/dashboard/PageHeader';
import { formatBlockType, getBlockSubtitle, getBlockTitle } from '@/app/components/resumes/blockLabels';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { createProfileApi } from '@/lib/api/profile';
import { createProfileBlocksApi } from '@/lib/api/profile-blocks';
import { toastApiError } from '@/lib/api/toast';
import { useApiClient } from '@/lib/hooks/useApiClient';
import { useBilling } from '@/lib/hooks/useBilling';
import { ACCEPTED_FILES, readResumeFile, type FileContent } from '@/lib/import/read-file';

type ProfileField = keyof ImportDraft['profile'];
const PROFILE_FIELDS: { key: ProfileField; label: string }[] = [
  { key: 'display_name', label: 'Name' },
  { key: 'bio', label: 'Bio' },
  { key: 'location', label: 'Location' },
  { key: 'phone', label: 'Phone' },
];

interface Row {
  entry: ImportDraft['entries'][number];
  title: string;
  subtitle: string | null;
  selected: boolean;
  duplicate: boolean;
  startDate: string;
}

interface Review {
  rows: Row[];
  /** Empty in the current profile, so the import may fill them in. */
  profile: { key: ProfileField; label: string; value: string; selected: boolean }[];
  skipped: ImportDraft['skipped'];
}

const asBlock = (entry: ImportDraft['entries'][number]) => entry as unknown as VersionBlockDetail;
const identity = (block: VersionBlockDetail) =>
  [block.block_type, getBlockTitle(block), getBlockSubtitle(block)].join('|').toLowerCase();

function toReview(draft: ImportDraft, profile: Profile, current: VersionBlockDetail[]): Review {
  const existing = new Set(current.map(identity));
  return {
    rows: draft.entries.map((entry) => {
      const duplicate = existing.has(identity(asBlock(entry)));
      return {
        entry,
        title: getBlockTitle(asBlock(entry)),
        subtitle: getBlockSubtitle(asBlock(entry)),
        selected: !duplicate,
        duplicate,
        startDate: '',
      };
    }),
    profile: PROFILE_FIELDS.flatMap(({ key, label }) => {
      const value = draft.profile[key]?.trim();
      return value && !profile[key] ? [{ key, label, value, selected: true }] : [];
    }),
    skipped: draft.skipped,
  };
}

export default function ImportPage() {
  const router = useRouter();
  const client = useApiClient();
  const billing = useBilling(client);
  const profileApi = useMemo(() => createProfileApi(client), [client]);
  const blocksApi = useMemo(() => createProfileBlocksApi(client), [client]);
  const fileInput = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<'reading' | 'saving' | null>(null);
  const [review, setReview] = useState<Review | null>(null);

  const aiAvailable = billing?.ai_available ?? false;

  async function read(getContent: () => Promise<FileContent>) {
    setBusy('reading');
    try {
      const content = await getContent();
      if (content.kind === 'text' && !aiAvailable) {
        throw new Error('Only JSON Resume files can be imported at the moment.');
      }
      const profile = await profileApi.getMyProfile();
      if (!profile) {
        toast.error('Create your page first');
        router.push('/dashboard');
        return;
      }
      const [response, latest] = await Promise.all([
        content.kind === 'json'
          ? client.post<ApiResponse<ImportDraft>>('/api/v1/import/json-resume', { resume: content.resume })
          : client.post<ApiResponse<ImportDraft>>('/api/v1/import/text', { text: content.text.slice(0, 40_000) }),
        profileApi.getLatestVersion('me'),
      ]);
      if (!response.data) throw new Error('We could not read this resume.');
      setReview(toReview(response.data, profile, latest?.blocks ?? []));
    } catch (err) {
      toastApiError(err, 'We could not read this resume');
    } finally {
      setBusy(null);
    }
  }

  function setRow(index: number, change: Partial<Row>) {
    setReview((current) =>
      current
        ? { ...current, rows: current.rows.map((row, i) => (i === index ? { ...row, ...change } : row)) }
        : current
    );
  }

  const selected = review?.rows.filter((row) => row.selected) ?? [];
  const incomplete = selected.filter((row) => row.entry.missing.length > 0 && !row.startDate).length;
  const fields = review?.profile.filter((field) => field.selected) ?? [];

  async function save() {
    setBusy('saving');
    try {
      // Entries first: if they fail, nothing has changed and the review is still open.
      if (selected.length > 0) {
        await blocksApi.applyBatchUpdate({
          creations: selected.map(({ entry, startDate }) => ({
            block_type: entry.block_type,
            data: (startDate ? { ...entry.data, start_date: startDate } : entry.data) as BatchUpdateCreation['data'],
          })),
          updates: [],
          deletions: [],
        });
      }
    } catch (err) {
      toastApiError(err, 'Could not save the entries');
      setBusy(null);
      return;
    }
    try {
      if (fields.length > 0) {
        await profileApi.updateProfile(Object.fromEntries(fields.map((field) => [field.key, field.value])));
      }
      toast.success(selected.length === 1 ? 'Added 1 entry' : `Added ${selected.length} entries`);
    } catch (err) {
      toastApiError(err, 'Your entries were added, but not your name and contact details');
    }
    router.push('/dashboard/profile/edit?tab=content');
  }

  return (
    <div className='h-full overflow-y-auto'>
      <PageHeader
        title='Import a resume'
        maxWidth='max-w-3xl'
        description={
          review
            ? 'Check what we read. Only the entries you keep are added; nothing you already have is changed.'
            : 'Start from the resume you have. You review everything before it is saved.'
        }
        actions={
          <Button variant='ghost' asChild>
            <Link href='/dashboard/profile'>
              <ArrowLeft className='size-4' />
              Profile
            </Link>
          </Button>
        }
      />
      <div className='max-w-3xl space-y-6 px-6 pb-12 md:px-10'>
        {!review ? (
          <>
            <section className='rounded-xl border border-dashed p-8 text-center'>
              <input
                ref={fileInput}
                type='file'
                accept={aiAvailable ? ACCEPTED_FILES : '.json'}
                className='sr-only'
                aria-label='Resume file'
                disabled={busy !== null || billing === null}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) void read(() => readResumeFile(file));
                }}
              />
              <Button onClick={() => fileInput.current?.click()} disabled={busy !== null || billing === null}>
                <Upload className='size-4' />
                {busy ? 'Reading your resume…' : 'Choose a file'}
              </Button>
              <p className='mt-3 text-[13px] text-muted-foreground'>
                {aiAvailable ? 'PDF, Word (.docx), text or JSON Resume, up to 10 MB' : 'JSON Resume (.json)'}
              </p>
            </section>
            {aiAvailable && (
              <section className='space-y-2'>
                <Label htmlFor='resume-text'>Or paste the text</Label>
                <Textarea
                  id='resume-text'
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  maxLength={40_000}
                  className='min-h-[180px]'
                />
                <Button
                  variant='outline'
                  disabled={busy !== null || text.trim().length < 100}
                  onClick={() => read(async () => ({ kind: 'text', text }))}
                >
                  Read this text
                </Button>
                <p className='text-[12px] text-muted-foreground'>
                  The text of your resume is sent to our AI provider to sort it into sections. This uses one AI action.
                  A JSON Resume file is read without AI.
                </p>
              </section>
            )}
          </>
        ) : (
          <>
            {review.profile.length > 0 && (
              <section className='rounded-xl border bg-card p-5'>
                <h2 className='text-sm font-semibold'>About you</h2>
                <ul className='mt-3 space-y-2'>
                  {review.profile.map((field) => (
                    <li key={field.key}>
                      <label className='flex cursor-pointer items-start gap-2.5 text-[13px]'>
                        <input
                          type='checkbox'
                          className='mt-0.5'
                          checked={field.selected}
                          onChange={(event) =>
                            setReview({
                              ...review,
                              profile: review.profile.map((item) =>
                                item.key === field.key ? { ...item, selected: event.target.checked } : item
                              ),
                            })
                          }
                        />
                        <span className='min-w-0'>
                          <span className='font-medium'>{field.label}: </span>
                          {field.value}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section className='rounded-xl border bg-card p-5'>
              <h2 className='text-sm font-semibold'>Entries ({review.rows.length})</h2>
              <ul className='mt-3 divide-y'>
                {review.rows.map((row, index) => (
                  <li key={index} className='py-3'>
                    <label className='flex cursor-pointer items-start gap-2.5'>
                      <input
                        type='checkbox'
                        className='mt-1'
                        checked={row.selected}
                        onChange={(event) => setRow(index, { selected: event.target.checked })}
                      />
                      <span className='min-w-0'>
                        <span className='block text-sm font-medium'>{row.title}</span>
                        <span className='block text-[12px] text-muted-foreground'>
                          {[
                            formatBlockType(String(row.entry.block_type)),
                            row.subtitle,
                            row.duplicate && 'already in your profile',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </span>
                    </label>
                    {row.selected && row.entry.missing.length > 0 && (
                      <div className='mt-2 ml-6 flex flex-wrap items-center gap-2'>
                        <Label htmlFor={`start-${index}`} className='text-[12px]'>
                          Start date (missing)
                        </Label>
                        <Input
                          id={`start-${index}`}
                          type='date'
                          className='w-auto'
                          value={row.startDate}
                          onChange={(event) => setRow(index, { startDate: event.target.value })}
                        />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
            {review.skipped.length > 0 && (
              <section className='rounded-xl border bg-card p-5 text-[13px]'>
                <h2 className='text-sm font-semibold'>Left out</h2>
                <ul className='mt-2 space-y-1 text-muted-foreground'>
                  {review.skipped.map((item, index) => (
                    <li key={index}>
                      {item.title}: {item.reason}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <div className='flex flex-wrap items-center gap-2'>
              <Button
                onClick={save}
                disabled={busy !== null || incomplete > 0 || selected.length + fields.length === 0}
              >
                {busy ? 'Saving…' : `Add ${selected.length} ${selected.length === 1 ? 'entry' : 'entries'}`}
              </Button>
              <Button variant='ghost' onClick={() => setReview(null)} disabled={busy !== null}>
                Start over
              </Button>
              {incomplete > 0 && (
                <p className='text-[13px] text-muted-foreground'>
                  Add the missing start {incomplete === 1 ? 'date' : 'dates'}, or untick the entry.
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

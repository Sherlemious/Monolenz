'use client';

import { useEffect, useState, type ReactNode } from 'react';
import type { Application, ApplicationStatus, Resume } from '@monolenz/types/entities';
import { APPLICATION_STATUSES } from '@monolenz/types/entities';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { STATUS_LABELS } from './statuses';

export interface ApplicationDraft {
  company: string;
  role: string;
  status: ApplicationStatus;
  job_url: string;
  location: string;
  resume_id: string;
  applied_on: string;
  follow_up_on: string;
  notes: string;
}

const EMPTY: ApplicationDraft = {
  company: '',
  role: '',
  status: 'saved',
  job_url: '',
  location: '',
  resume_id: '',
  applied_on: '',
  follow_up_on: '',
  notes: '',
};

export function draftFromApplication(application: Application): ApplicationDraft {
  return {
    company: application.company,
    role: application.role,
    status: application.status,
    job_url: application.job_url ?? '',
    location: application.location ?? '',
    resume_id: application.resume_id ?? '',
    applied_on: application.applied_on ?? '',
    follow_up_on: application.follow_up_on ?? '',
    notes: application.notes ?? '',
  };
}

export function ApplicationDialog({
  open,
  onOpenChange,
  initial,
  defaultResumeId,
  defaultStatus,
  resumes,
  submitting,
  onSubmit,
  onDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: Application | null;
  defaultResumeId?: string | null;
  defaultStatus?: ApplicationStatus | null;
  resumes: Resume[];
  submitting: boolean;
  onSubmit: (draft: ApplicationDraft) => void;
  onDelete?: () => void;
}) {
  const [draft, setDraft] = useState<ApplicationDraft>(EMPTY);

  useEffect(() => {
    if (!open) return;
    if (initial) {
      setDraft(draftFromApplication(initial));
      return;
    }
    setDraft({
      ...EMPTY,
      status: defaultStatus ?? 'saved',
      resume_id: defaultResumeId && resumes.some((resume) => resume.id === defaultResumeId) ? defaultResumeId : '',
    });
  }, [open, initial, defaultResumeId, defaultStatus, resumes]);

  const editing = Boolean(initial);

  function set<K extends keyof ApplicationDraft>(key: K, value: ApplicationDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className='max-h-[min(720px,calc(100%-2rem))] overflow-y-auto sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle>{editing ? 'Edit application' : 'Log an application'}</DialogTitle>
          <DialogDescription>
            Keep the role, the resume you sent, and the next date you need to follow up.
          </DialogDescription>
        </DialogHeader>

        <form
          className='grid gap-4'
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit(draft);
          }}
        >
          <div className='grid gap-4 sm:grid-cols-2'>
            <Field label='Role' htmlFor='application-role'>
              <Input
                id='application-role'
                value={draft.role}
                onChange={(event) => set('role', event.target.value)}
                placeholder='Product engineer'
                maxLength={255}
                required
              />
            </Field>
            <Field label='Company' htmlFor='application-company'>
              <Input
                id='application-company'
                value={draft.company}
                onChange={(event) => set('company', event.target.value)}
                placeholder='Northwind Labs'
                maxLength={255}
                required
              />
            </Field>
          </div>

          <div className='grid gap-4 sm:grid-cols-2'>
            <Field label='Status' htmlFor='application-status'>
              <Select value={draft.status} onValueChange={(value) => set('status', value as ApplicationStatus)}>
                <SelectTrigger id='application-status' className='w-full'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {APPLICATION_STATUSES.map((status) => (
                    <SelectItem key={status} value={status}>
                      {STATUS_LABELS[status]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label='Location' htmlFor='application-location'>
              <Input
                id='application-location'
                value={draft.location}
                onChange={(event) => set('location', event.target.value)}
                placeholder='Cairo, or Remote'
                maxLength={255}
              />
            </Field>
          </div>

          <Field label='Job link' htmlFor='application-url'>
            <Input
              id='application-url'
              type='url'
              value={draft.job_url}
              onChange={(event) => set('job_url', event.target.value)}
              placeholder='https://'
              maxLength={500}
            />
          </Field>

          <Field label='Resume sent' htmlFor='application-resume'>
            <Select
              value={draft.resume_id || 'none'}
              onValueChange={(value) => set('resume_id', value === 'none' ? '' : value)}
            >
              <SelectTrigger id='application-resume' className='w-full'>
                <SelectValue placeholder='No resume linked' />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='none'>No resume linked</SelectItem>
                {resumes.map((resume) => (
                  <SelectItem key={resume.id} value={resume.id}>
                    {resume.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <div className='grid gap-4 sm:grid-cols-2'>
            <Field label='Applied on' htmlFor='application-applied'>
              <Input
                id='application-applied'
                type='date'
                value={draft.applied_on}
                onChange={(event) => set('applied_on', event.target.value)}
              />
            </Field>
            <Field label='Follow up on' htmlFor='application-follow-up'>
              <Input
                id='application-follow-up'
                type='date'
                value={draft.follow_up_on}
                onChange={(event) => set('follow_up_on', event.target.value)}
              />
            </Field>
          </div>

          <Field label='Notes' htmlFor='application-notes'>
            <Textarea
              id='application-notes'
              value={draft.notes}
              onChange={(event) => set('notes', event.target.value)}
              placeholder='Recruiter name, what they asked, what you still owe them'
              rows={4}
              maxLength={8000}
            />
          </Field>

          <DialogFooter className='sm:justify-between'>
            {editing && onDelete ? (
              <Button
                type='button'
                variant='ghost'
                className='text-destructive'
                onClick={onDelete}
                disabled={submitting}
              >
                Delete
              </Button>
            ) : (
              <span />
            )}
            <div className='flex items-center gap-2'>
              <Button type='button' variant='outline' onClick={() => onOpenChange(false)} disabled={submitting}>
                Cancel
              </Button>
              <Button type='submit' disabled={submitting}>
                {submitting ? 'Saving…' : editing ? 'Save changes' : 'Add application'}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <div className='space-y-1.5'>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}

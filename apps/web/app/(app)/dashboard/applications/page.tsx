'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Briefcase, Plus } from 'lucide-react';
import { toast } from 'sonner';
import type { Application, ApplicationStatus, Resume } from '@monolenz/types/entities';
import { PageHeader } from '@/app/components/dashboard/PageHeader';
import { ApplicationDialog, type ApplicationDraft } from '@/app/components/applications/ApplicationDialog';
import { KanbanBoard } from '@/app/components/applications/KanbanBoard';
import { BOARD_STATUSES, compareFollowUps, followUpTone, formatDay } from '@/app/components/applications/statuses';
import { Button } from '@/components/ui/button';
import { useApiClient } from '@/lib/hooks/useApiClient';
import { createApplicationApi } from '@/lib/api/applications';
import { createProfileApi } from '@/lib/api/profile';
import { createResumeApi } from '@/lib/api/resumes';
import { ApiError } from '@/lib/api/common';
import { cn } from '@/lib/utils';

function toPayload(draft: ApplicationDraft) {
  return {
    company: draft.company.trim(),
    role: draft.role.trim(),
    status: draft.status,
    job_url: draft.job_url.trim() || null,
    location: draft.location.trim() || null,
    resume_id: draft.resume_id || null,
    applied_on: draft.applied_on || null,
    follow_up_on: draft.follow_up_on || null,
    notes: draft.notes.trim() || null,
  };
}

function messageFromError(err: unknown, fallback: string): string {
  if (!(err instanceof ApiError)) return fallback;
  const body = err.body;
  if (body && typeof body === 'object' && 'message' in body) {
    const message = (body as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim()) return message;
  }
  if (err.status === 404) return 'Create a profile before tracking applications';
  return fallback;
}

export default function ApplicationsPage() {
  return (
    <Suspense
      fallback={
        <div className='h-full flex items-center justify-center text-sm text-muted-foreground'>
          Loading applications…
        </div>
      }
    >
      <ApplicationsBoard />
    </Suspense>
  );
}

function ApplicationsBoard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedResume = searchParams.get('resume');
  const client = useApiClient();
  const applicationApi = useMemo(() => createApplicationApi(client), [client]);
  const profileApi = useMemo(() => createProfileApi(client), [client]);
  const resumeApi = useMemo(() => createResumeApi(client), [client]);

  const [applications, setApplications] = useState<Application[] | null>(null);
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [hasProfile, setHasProfile] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [createStatus, setCreateStatus] = useState<ApplicationStatus>('saved');
  const [editing, setEditing] = useState<Application | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropStatus, setDropStatus] = useState<ApplicationStatus | null>(null);
  const openedFromQuery = useRef(false);

  const load = useCallback(async () => {
    try {
      const profile = await profileApi.getMyProfile();
      if (!profile) {
        setHasProfile(false);
        setApplications([]);
        return;
      }
      const [list, resumeList] = await Promise.all([applicationApi.list(), resumeApi.list().catch(() => [])]);
      setApplications(list);
      setResumes(resumeList);
      setHasProfile(true);
    } catch (err) {
      console.error(err);
      toast.error(messageFromError(err, 'Could not load applications'));
      setApplications([]);
    }
  }, [applicationApi, profileApi, resumeApi]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    openedFromQuery.current = false;
  }, [requestedResume]);

  useEffect(() => {
    if (!requestedResume || applications === null || openedFromQuery.current) return;
    openedFromQuery.current = true;
    setEditing(null);
    setDialogOpen(true);
  }, [requestedResume, applications]);

  const grouped = useMemo(() => {
    const byStatus = new Map<ApplicationStatus, Application[]>();
    for (const status of BOARD_STATUSES) byStatus.set(status, []);
    for (const application of applications ?? []) {
      const bucket = byStatus.get(application.status);
      if (bucket) bucket.push(application);
    }
    for (const bucket of byStatus.values()) bucket.sort(compareFollowUps);
    return byStatus;
  }, [applications]);

  const attention = useMemo(
    () =>
      (applications ?? []).filter((item) => {
        const tone = followUpTone(item.follow_up_on, item.status);
        return tone === 'overdue' || tone === 'today';
      }),
    [applications]
  );

  function openCreate(status: ApplicationStatus = 'saved') {
    setEditing(null);
    setCreateStatus(status);
    setDialogOpen(true);
    if (requestedResume) router.replace('/dashboard/applications');
  }

  function openEdit(application: Application) {
    setEditing(application);
    setDialogOpen(true);
  }

  async function handleSubmit(draft: ApplicationDraft) {
    if (!draft.role.trim() || !draft.company.trim()) {
      toast.error('Role and company are required');
      return;
    }
    setSubmitting(true);
    try {
      const payload = toPayload(draft);
      if (editing) {
        const updated = await applicationApi.update(editing.id, payload);
        setApplications((current) => (current ?? []).map((item) => (item.id === updated.id ? updated : item)));
        toast.success('Application saved');
      } else {
        const created = await applicationApi.create(payload);
        setApplications((current) => [created, ...(current ?? [])]);
        toast.success('Application added');
      }
      setDialogOpen(false);
      setEditing(null);
      if (requestedResume) router.replace('/dashboard/applications');
    } catch (err) {
      toast.error(messageFromError(err, 'Could not save application'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    if (!editing) return;
    if (!window.confirm(`Delete the ${editing.role} application at ${editing.company}?`)) return;
    setSubmitting(true);
    try {
      await applicationApi.delete(editing.id);
      setApplications((current) => (current ?? []).filter((item) => item.id !== editing.id));
      setDialogOpen(false);
      setEditing(null);
      toast.success('Application deleted');
    } catch (err) {
      toast.error(messageFromError(err, 'Could not delete application'));
    } finally {
      setSubmitting(false);
    }
  }

  async function moveApplication(id: string, status: ApplicationStatus) {
    const current = applications ?? [];
    const target = current.find((item) => item.id === id);
    if (!target || target.status === status) return;
    const previous = current;
    setApplications(current.map((item) => (item.id === id ? { ...item, status } : item)));
    try {
      const updated = await applicationApi.update(id, { status });
      setApplications((latest) => (latest ?? []).map((item) => (item.id === id ? updated : item)));
    } catch (err) {
      setApplications(previous);
      toast.error(messageFromError(err, 'Could not move application'));
    }
  }

  if (!hasProfile) {
    return (
      <EmptyApplications
        title='Create a profile first'
        description='Applications stay attached to your profile, next to the resumes you send.'
        href='/dashboard/profile'
        action='Set up profile'
      />
    );
  }

  return (
    <div className='flex h-full min-h-0 flex-col'>
      <div className='shrink-0'>
        <PageHeader
          title='Applications'
          description='Drag a card when the status changes. Click it to edit the role, resume, and follow-up.'
          actions={
            <Button onClick={() => openCreate('saved')} disabled={applications === null}>
              <Plus className='size-4' />
              Log application
            </Button>
          }
        />
      </div>

      <div className='flex min-h-0 flex-1 flex-col px-4 pb-4 md:px-6'>
        {attention.length > 0 && (
          <div className='mb-3 flex items-center gap-2 overflow-x-auto'>
            <span className='shrink-0 text-[12px] text-muted-foreground'>Due</span>
            {attention.map((item) => {
              const tone = followUpTone(item.follow_up_on, item.status);
              return (
                <button
                  key={item.id}
                  type='button'
                  onClick={() => openEdit(item)}
                  className={cn(
                    'shrink-0 rounded-full border px-2.5 py-1 text-[12px] transition-colors hover:bg-secondary',
                    tone === 'overdue'
                      ? 'border-danger-border bg-danger-soft text-danger'
                      : 'border-accent-border bg-accent-soft'
                  )}
                >
                  {item.company} {tone === 'overdue' ? 'overdue' : 'today'}
                  {item.follow_up_on ? ` ${formatDay(item.follow_up_on)}` : ''}
                </button>
              );
            })}
          </div>
        )}

        {applications === null ? (
          <div className='flex min-h-0 flex-1 gap-3 overflow-hidden'>
            {BOARD_STATUSES.map((status) => (
              <div key={status} className='h-full w-[272px] shrink-0 rounded-xl bg-secondary animate-pulse' />
            ))}
          </div>
        ) : (
          <KanbanBoard
            columns={grouped}
            draggingId={draggingId}
            dropStatus={dropStatus}
            onDragStart={setDraggingId}
            onDragEnd={() => {
              setDraggingId(null);
              setDropStatus(null);
            }}
            onDropStatus={setDropStatus}
            onMove={(id, status) => void moveApplication(id, status)}
            onOpen={openEdit}
            onCreate={openCreate}
          />
        )}
      </div>

      <ApplicationDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) {
            setEditing(null);
            if (requestedResume) router.replace('/dashboard/applications');
          }
        }}
        initial={editing}
        defaultResumeId={requestedResume}
        defaultStatus={editing ? null : createStatus}
        resumes={resumes}
        submitting={submitting}
        onSubmit={handleSubmit}
        onDelete={editing ? handleDelete : undefined}
      />
    </div>
  );
}

function EmptyApplications({
  title,
  description,
  href,
  action,
}: {
  title: string;
  description: string;
  href: string;
  action: string;
}) {
  return (
    <div className='flex h-full flex-col items-center justify-center gap-3 p-8 text-center'>
      <Briefcase className='size-6 text-muted-foreground' />
      <h2 className='font-serif text-3xl'>{title}</h2>
      <p className='max-w-sm text-sm text-muted-foreground'>{description}</p>
      <Button asChild className='mt-2'>
        <Link href={href}>{action}</Link>
      </Button>
    </div>
  );
}

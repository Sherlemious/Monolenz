'use client';

import { useRef, type KeyboardEvent, type MouseEvent } from 'react';
import Link from 'next/link';
import { ArrowUpRight, FileText, MapPin, Plus } from 'lucide-react';
import type { Application, ApplicationStatus } from '@monolenz/types/entities';
import { cn } from '@/lib/utils';
import {
  BOARD_STATUSES,
  OPEN_STATUSES,
  STATUS_HINTS,
  STATUS_LABELS,
  STATUS_RAIL,
  followUpTone,
  formatDay,
} from './statuses';

export function KanbanBoard({
  columns,
  draggingId,
  dropStatus,
  onDragStart,
  onDragEnd,
  onDropStatus,
  onMove,
  onOpen,
  onCreate,
}: {
  columns: Map<ApplicationStatus, Application[]>;
  draggingId: string | null;
  dropStatus: ApplicationStatus | null;
  onDragStart: (id: string) => void;
  onDragEnd: () => void;
  onDropStatus: (status: ApplicationStatus | null) => void;
  onMove: (id: string, status: ApplicationStatus) => void;
  onOpen: (application: Application) => void;
  onCreate: (status: ApplicationStatus) => void;
}) {
  return (
    <div className='flex h-full min-h-0 gap-3 overflow-x-auto pb-1 snap-x snap-mandatory'>
      {BOARD_STATUSES.map((status, index) => {
        const items = columns.get(status) ?? [];
        const activeDrop = dropStatus === status && draggingId !== null;
        const closed = !OPEN_STATUSES.includes(status);
        const previous = BOARD_STATUSES[index - 1];
        const showBreak = closed && previous !== undefined && OPEN_STATUSES.includes(previous);

        return (
          <div key={status} className='flex h-full shrink-0'>
            {showBreak && <div className='mr-3 flex w-px shrink-0 bg-border' aria-hidden />}
            <section
              aria-label={STATUS_LABELS[status]}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
                if (dropStatus !== status) onDropStatus(status);
              }}
              onDrop={(event) => {
                event.preventDefault();
                const id = event.dataTransfer.getData('text/plain') || draggingId;
                onDropStatus(null);
                onDragEnd();
                if (id) onMove(id, status);
              }}
              className={cn(
                'flex h-full w-[272px] snap-start flex-col overflow-hidden rounded-xl border bg-bg-sunken/70 transition-[border-color,background-color] duration-200',
                activeDrop && 'border-foreground bg-secondary/80',
                closed && !activeDrop && 'bg-bg-sunken/40'
              )}
            >
              <header className='shrink-0'>
                <div className={cn('h-1', STATUS_RAIL[status])} />
                <div className='px-3 pt-3 pb-2'>
                  <div className='flex items-center justify-between gap-2'>
                    <h2 className='text-[13px] font-semibold tracking-[-0.01em]'>{STATUS_LABELS[status]}</h2>
                    <span className='inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-card px-1.5 text-[11px] tabular-nums text-muted-foreground ring-1 ring-border'>
                      {items.length}
                    </span>
                  </div>
                  <p className='mt-0.5 text-[12px] text-muted-foreground'>{STATUS_HINTS[status]}</p>
                </div>
              </header>

              <ul className='flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2'>
                {activeDrop && (
                  <li className='rounded-lg border border-dashed border-foreground/40 bg-card/70 px-3 py-4 text-center text-[12px] text-muted-foreground'>
                    Drop to move here
                  </li>
                )}
                {items.length === 0 && !activeDrop && (
                  <li className='px-2 py-6 text-center text-[12px] text-muted-foreground'>Nothing in this lane.</li>
                )}
                {items.map((application) => (
                  <KanbanCard
                    key={application.id}
                    application={application}
                    dragging={draggingId === application.id}
                    onDragStart={() => onDragStart(application.id)}
                    onDragEnd={onDragEnd}
                    onOpen={() => onOpen(application)}
                  />
                ))}
              </ul>

              <div className='shrink-0 border-t border-border/70 p-2'>
                <button
                  type='button'
                  onClick={() => onCreate(status)}
                  className='flex h-8 w-full items-center justify-center gap-1.5 rounded-md text-[12px] text-muted-foreground transition-colors hover:bg-card hover:text-foreground'
                >
                  <Plus className='size-3.5' />
                  Log here
                </button>
              </div>
            </section>
          </div>
        );
      })}
    </div>
  );
}

function KanbanCard({
  application,
  dragging,
  onDragStart,
  onDragEnd,
  onOpen,
}: {
  application: Application;
  dragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onOpen: () => void;
}) {
  const dragged = useRef(false);
  const tone = followUpTone(application.follow_up_on, application.status);

  function openIfClick(event: MouseEvent | KeyboardEvent) {
    if (dragged.current) return;
    const target = event.target;
    if (target instanceof Element && target.closest('[data-no-drag]')) return;
    onOpen();
  }

  return (
    <li>
      <article
        draggable
        tabIndex={0}
        onClick={openIfClick}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          openIfClick(event);
        }}
        onDragStart={(event) => {
          const target = event.target;
          if (target instanceof Element && target.closest('[data-no-drag]')) {
            event.preventDefault();
            return;
          }
          dragged.current = true;
          event.dataTransfer.setData('text/plain', application.id);
          event.dataTransfer.effectAllowed = 'move';
          onDragStart();
        }}
        onDragEnd={() => {
          onDragEnd();
          window.setTimeout(() => {
            dragged.current = false;
          }, 40);
        }}
        className={cn(
          'cursor-grab rounded-lg border bg-card px-3 py-2.5 shadow-[var(--shadow-1)] outline-none transition-[transform,opacity,box-shadow] duration-200 active:cursor-grabbing',
          'hover:-translate-y-px hover:shadow-[var(--shadow-2)] focus-visible:ring-2 focus-visible:ring-ring',
          dragging && 'scale-[0.98] opacity-40 shadow-none',
          tone === 'overdue' && 'border-danger-border',
          tone === 'today' && 'border-accent-border'
        )}
      >
        <div className='flex items-start gap-2'>
          <div className='min-w-0 flex-1'>
            <h3 className='truncate text-[13px] font-semibold tracking-[-0.01em]'>{application.role}</h3>
            <p className='mt-0.5 truncate text-[12px] text-muted-foreground'>{application.company}</p>
          </div>
          {application.job_url && (
            <a
              data-no-drag
              href={application.job_url}
              target='_blank'
              rel='noopener noreferrer'
              aria-label={`Open the ${application.company} posting`}
              className='mt-0.5 text-muted-foreground hover:text-foreground'
            >
              <ArrowUpRight className='size-3.5' />
            </a>
          )}
        </div>

        {(application.location || application.resume) && (
          <div className='mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground'>
            {application.location && (
              <span className='inline-flex min-w-0 items-center gap-1'>
                <MapPin className='size-3 shrink-0' />
                <span className='truncate'>{application.location}</span>
              </span>
            )}
            {application.resume && (
              <Link
                data-no-drag
                href={`/dashboard/resumes/${application.resume.id}`}
                className='inline-flex min-w-0 items-center gap-1 hover:text-foreground'
              >
                <FileText className='size-3 shrink-0' />
                <span className='truncate'>{application.resume.name}</span>
              </Link>
            )}
          </div>
        )}

        {application.notes && (
          <p className='mt-2 line-clamp-2 text-[12px] leading-snug text-muted-foreground'>{application.notes}</p>
        )}

        <div className='mt-2 flex items-center justify-between gap-2 text-[11px]'>
          <span className='text-muted-foreground'>
            {application.applied_on ? `Applied ${formatDay(application.applied_on)}` : 'Not applied yet'}
          </span>
          {application.follow_up_on && (
            <span
              className={cn(
                'shrink-0 rounded-full px-1.5 py-0.5',
                tone === 'overdue' && 'bg-danger-soft font-medium text-danger',
                tone === 'today' && 'bg-accent-soft font-medium text-foreground',
                tone === 'soon' && 'bg-secondary text-foreground',
                !tone && 'text-muted-foreground'
              )}
            >
              {tone === 'overdue' ? 'Overdue' : tone === 'today' ? 'Today' : 'Follow up'}{' '}
              {formatDay(application.follow_up_on)}
            </span>
          )}
        </div>
      </article>
    </li>
  );
}

'use client';

import { useRef, type KeyboardEvent, type MouseEvent } from 'react';
import Link from 'next/link';
import { ArrowUpRight, FileText, MapPin, MoreHorizontal, Pencil, Plus } from 'lucide-react';
import type { Application, ApplicationStatus } from '@monolenz/types/entities';
import { cn } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  BOARD_STATUSES,
  OPEN_STATUSES,
  STATUS_HINTS,
  STATUS_LABELS,
  STATUS_RAIL,
  followUpTone,
  formatDay,
  formatSince,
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
  statuses = BOARD_STATUSES,
  emptyLabel = 'Nothing in this lane.',
}: {
  columns: Map<ApplicationStatus, Application[]>;
  /** Lanes to show (closed lanes can be hidden). */
  statuses?: ApplicationStatus[];
  /** Shown in empty lanes (e.g. while a search filters everything out). */
  emptyLabel?: string;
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
    <div className='flex h-full min-h-0 flex-1 gap-3 overflow-x-auto pb-1 snap-x snap-proximity'>
      {statuses.map((status, index) => {
        const items = columns.get(status) ?? [];
        const activeDrop = dropStatus === status && draggingId !== null;
        const closed = !OPEN_STATUSES.includes(status);
        const previous = statuses[index - 1];
        const showBreak = closed && previous !== undefined && OPEN_STATUSES.includes(previous);

        return (
          <div key={status} className='flex h-full min-w-[min(85vw,264px)] max-w-[340px] flex-1 shrink-0'>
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
                'flex h-full w-full min-w-0 snap-start flex-col overflow-hidden rounded-xl border bg-bg-sunken/70 transition-[border-color,background-color] duration-200',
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
                  <li className='px-2 py-6 text-center text-[12px] text-muted-foreground'>{emptyLabel}</li>
                )}
                {items.map((application) => (
                  <KanbanCard
                    key={application.id}
                    application={application}
                    dragging={draggingId === application.id}
                    onDragStart={() => onDragStart(application.id)}
                    onDragEnd={onDragEnd}
                    onOpen={() => onOpen(application)}
                    onMove={(next) => onMove(application.id, next)}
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
  onMove,
}: {
  application: Application;
  dragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onOpen: () => void;
  onMove: (status: ApplicationStatus) => void;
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
          'group/card cursor-grab rounded-lg border bg-card px-3 py-2.5 shadow-[var(--shadow-1)] outline-none transition-[transform,opacity,box-shadow] duration-200 active:cursor-grabbing',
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
          <MoveMenu application={application} onMove={onMove} onOpen={onOpen} />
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
            {application.applied_on
              ? `Applied ${formatDay(application.applied_on)} · ${formatSince(application.applied_on)}`
              : 'Not applied yet'}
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

/**
 * Status changes without dragging: touch screens have no HTML5 drag and drop,
 * and keyboard users need a way too. Hidden until hover/focus on devices with
 * a mouse; always visible on touch.
 */
function MoveMenu({
  application,
  onMove,
  onOpen,
}: {
  application: Application;
  onMove: (status: ApplicationStatus) => void;
  onOpen: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        data-no-drag
        aria-label={`Move or edit ${application.role} at ${application.company}`}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
        className={cn(
          '-mr-1 -mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-opacity',
          'hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-secondary',
          '[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/card:opacity-100 [@media(hover:hover)]:group-focus-within/card:opacity-100 [@media(hover:hover)]:data-[state=open]:opacity-100'
        )}
      >
        <MoreHorizontal className='size-4' />
      </DropdownMenuTrigger>
      <DropdownMenuContent data-no-drag align='end' className='w-48' onClick={(event) => event.stopPropagation()}>
        <DropdownMenuLabel className='text-[11px] font-medium uppercase tracking-wide text-muted-foreground'>
          Move to
        </DropdownMenuLabel>
        {BOARD_STATUSES.filter((status) => status !== application.status).map((status) => (
          <DropdownMenuItem key={status} onSelect={() => onMove(status)}>
            <span className={cn('size-2 rounded-full', STATUS_RAIL[status])} aria-hidden />
            {STATUS_LABELS[status]}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onOpen}>
          <Pencil className='size-3.5' />
          Edit details
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

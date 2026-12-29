'use client';

import { useState } from 'react';
import type { Insights } from '@monolenz/types/entities';

const SERIES = [
  { key: 'profile', label: 'Public page', color: 'var(--viz-1)' },
  { key: 'resumes', label: 'Shared resumes', color: 'var(--viz-2)' },
] as const;

const formatDate = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en', { timeZone: 'UTC', ...options });

/** The next round number at or above the largest day, so the axis ends on a label people can read. */
function axisTop(max: number): number {
  if (max <= 4) return 4;
  const step = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 6, 8, 10].map((factor) => factor * step).find((value) => value >= max)!;
}

/** Visitors per day, stacked by where they landed. */
export function VisitorChart({ daily }: { daily: Insights['daily'] }) {
  const [active, setActive] = useState<number | null>(null);
  const top = axisTop(Math.max(...daily.map((day) => day.profile + day.resumes)));
  const labelEvery = Math.ceil(daily.length / 7);
  const day = active === null ? null : daily[active];

  return (
    <figure className='[--viz-1:#257de0] [--viz-2:#f47230] dark:[--viz-1:#338ced] dark:[--viz-2:#e76624]'>
      <figcaption className='flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted-foreground'>
        {SERIES.map((series) => (
          <span key={series.key} className='inline-flex items-center gap-1.5'>
            <span className='size-2.5 rounded-[3px]' style={{ background: series.color }} aria-hidden />
            {series.label}
          </span>
        ))}
      </figcaption>

      <div className='relative mt-4 h-44 pl-8' onPointerLeave={() => setActive(null)}>
        {[1, 0.5, 0].map((share) => (
          <div key={share} className='absolute inset-x-0 flex items-center' style={{ top: `${(1 - share) * 100}%` }}>
            <span className='w-6 -translate-y-1/2 pr-1 text-right text-[11px] tabular-nums text-muted-foreground'>
              {top * share}
            </span>
            <span className='absolute left-8 right-0 top-0 h-px bg-border' aria-hidden />
          </div>
        ))}
        <div className='relative flex h-full'>
          {daily.map((entry, index) => (
            <button
              key={entry.date}
              type='button'
              className='group flex h-full min-w-0 flex-1 cursor-default flex-col items-center justify-end outline-none focus-visible:bg-foreground/5'
              aria-label={`${formatDate(entry.date, { day: 'numeric', month: 'long' })}: ${entry.profile} on your public page, ${entry.resumes} on shared resumes`}
              onPointerEnter={() => setActive(index)}
              onFocus={() => setActive(index)}
              onBlur={() => setActive(null)}
            >
              <span className='flex h-full w-[70%] max-w-6 flex-col-reverse gap-0.5 group-hover:brightness-110'>
                {SERIES.map((series) =>
                  entry[series.key] > 0 ? (
                    <span
                      key={series.key}
                      className='block last:rounded-t-[4px]'
                      style={{ height: `${(entry[series.key] / top) * 100}%`, background: series.color }}
                    />
                  ) : null
                )}
              </span>
            </button>
          ))}
        </div>
        {day && active !== null && (
          <div
            className='pointer-events-none absolute top-0 z-10 w-40 rounded-md border bg-popover p-2.5 text-[12px] shadow-[var(--shadow-2)]'
            style={active < daily.length / 2 ? { right: 0 } : { left: 32 }}
          >
            <p className='text-muted-foreground'>
              {formatDate(day.date, { weekday: 'short', day: 'numeric', month: 'short' })}
            </p>
            {SERIES.map((series) => (
              <p key={series.key} className='mt-1 flex items-center gap-1.5'>
                <span className='h-0.5 w-3 rounded-full' style={{ background: series.color }} aria-hidden />
                <span className='font-semibold tabular-nums'>{day[series.key]}</span>
                <span className='text-muted-foreground'>{series.label}</span>
              </p>
            ))}
          </div>
        )}
      </div>
      <div className='mt-2 flex pl-8 text-[11px] text-muted-foreground' aria-hidden>
        {daily.map((entry, index) => (
          <span key={entry.date} className='min-w-0 flex-1 overflow-visible whitespace-nowrap text-center'>
            {(daily.length - 1 - index) % labelEvery === 0
              ? formatDate(entry.date, { day: 'numeric', month: 'short' })
              : ''}
          </span>
        ))}
      </div>

      <details className='mt-4 text-[13px]'>
        <summary className='cursor-pointer text-muted-foreground'>Show as a table</summary>
        <div className='mt-2 max-h-64 overflow-y-auto'>
          <table className='w-full text-left tabular-nums'>
            <thead className='text-muted-foreground'>
              <tr>
                <th className='py-1 font-medium'>Day</th>
                <th className='py-1 text-right font-medium'>Public page</th>
                <th className='py-1 text-right font-medium'>Shared resumes</th>
              </tr>
            </thead>
            <tbody>
              {[...daily].reverse().map((entry) => (
                <tr key={entry.date} className='border-t'>
                  <td className='py-1'>
                    {formatDate(entry.date, { day: 'numeric', month: 'short', year: 'numeric' })}
                  </td>
                  <td className='py-1 text-right'>{entry.profile}</td>
                  <td className='py-1 text-right'>{entry.resumes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

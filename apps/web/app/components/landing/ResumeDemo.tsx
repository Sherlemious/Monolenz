'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

const JOBS = [
  {
    id: 'frontend',
    label: 'Frontend engineer',
    post: 'You build accessible interfaces in React and TypeScript, and you care how fast they load.',
    summary: 'Product engineer who makes complicated screens quick and easy to use.',
  },
  {
    id: 'manager',
    label: 'Engineering manager',
    post: 'You lead a team, run hiring, and help engineers grow while the work still ships.',
    summary: 'Engineer who leads. Seven years of shipping products, three of growing the people behind them.',
  },
  {
    id: 'data',
    label: 'Data engineer',
    post: 'You own our pipelines in Python and SQL, and keep Postgres healthy as we grow.',
    summary: 'Engineer who started in data and never stopped caring where the numbers come from.',
  },
] as const;

type Job = (typeof JOBS)[number]['id'];

interface Entry {
  section: 'Experience' | 'Projects' | 'Certifications' | 'Skills';
  jobs: Job[];
  title?: string;
  place?: string;
  dates?: string;
  /** `[words]` are marked for the jobs listed after the bar: `[React|frontend]`. */
  lines: string[];
}

const ENTRIES: Entry[] = [
  {
    section: 'Experience',
    jobs: ['frontend', 'manager', 'data'],
    title: 'Senior Product Engineer',
    place: 'Northwind Labs',
    dates: '2023 – Present',
    lines: [
      'Rebuilt checkout in [React|frontend] and [TypeScript|frontend]; [load time|frontend] fell from 4.1 s to 1.6 s.',
      '[Lead a team|manager] of five and run [hiring|manager] for the product group.',
      'Moved reporting to [Postgres|data]; the nightly job went from 3 hours to 20 minutes.',
    ],
  },
  {
    section: 'Experience',
    jobs: ['frontend'],
    title: 'Frontend Engineer',
    place: 'Paperplane',
    dates: '2020 – 2023',
    lines: ['Built the [accessible|frontend] component library that four product teams still use.'],
  },
  {
    section: 'Experience',
    jobs: ['manager'],
    title: 'Support Team Lead',
    place: 'Halden Foods',
    dates: '2019 – 2020',
    lines: ['Coached eight people; three [grew|manager] into engineering roles.'],
  },
  {
    section: 'Experience',
    jobs: ['data'],
    title: 'Data Analyst',
    place: 'Citywide Transit',
    dates: '2017 – 2019',
    lines: ['Wrote the [Python|data] [pipelines|data] behind the daily punctuality report.'],
  },
  {
    section: 'Projects',
    jobs: ['frontend'],
    title: 'Tidetable',
    dates: '2024',
    lines: ['Tide times that work offline and with a [screen reader|frontend].'],
  },
  {
    section: 'Projects',
    jobs: ['data'],
    title: 'Open Stops',
    dates: '2022',
    lines: ['A cleaned data set of 40,000 bus stops, refreshed weekly with [SQL|data].'],
  },
  {
    section: 'Certifications',
    jobs: ['manager'],
    title: 'Coaching for Managers',
    dates: '2025',
    lines: [],
  },
  { section: 'Skills', jobs: ['frontend'], lines: ['React, TypeScript, CSS, Accessibility, Testing'] },
  { section: 'Skills', jobs: ['manager'], lines: ['Hiring, Coaching, Planning, Product discovery'] },
  { section: 'Skills', jobs: ['data'], lines: ['Python, SQL, Postgres, Airflow, Data modelling'] },
];

const SECTIONS = ['Experience', 'Projects', 'Certifications', 'Skills'] as const;

function Collapsible({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <div className='sheet-entry' data-on={on} aria-hidden={!on}>
      <div>{children}</div>
    </div>
  );
}

function marked(line: string, job: Job | null): ReactNode[] {
  let strokes = 0;
  return line.split(/(\[[^\]]+\])/).map((part, index) => {
    const match = /^\[(.+)\|(.+)\]$/.exec(part);
    if (!match) return part;
    const on = match[2] === job;
    return (
      <mark
        key={index}
        className='marker'
        data-on={on}
        style={on ? ({ '--stroke-delay': `${320 + strokes++ * 160}ms` } as React.CSSProperties) : undefined}
      >
        {match[1]}
      </mark>
    );
  });
}

/** The product in one gesture: choose a job, and the same profile becomes a different resume. */
export function ResumeDemo() {
  const [job, setJob] = useState<Job>('frontend');
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  const current = JOBS.find((item) => item.id === job)!;
  const used = ENTRIES.filter((entry) => entry.jobs.includes(job)).length;

  return (
    <div className='flex h-full flex-col'>
      <fieldset>
        <legend className='text-sm font-medium'>Alex is applying as</legend>
        <div className='mt-2 flex flex-wrap gap-2'>
          {JOBS.map((item) => (
            <label
              key={item.id}
              className={cn(
                'cursor-pointer rounded-md px-3 py-2 text-sm font-medium ring-1 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-foreground',
                item.id === job
                  ? 'bg-foreground text-[var(--background)] ring-foreground'
                  : 'text-foreground ring-border-strong hover:bg-secondary'
              )}
            >
              <input
                type='radio'
                name='demo-job'
                className='sr-only'
                checked={item.id === job}
                onChange={() => setJob(item.id)}
              />
              {item.label}
            </label>
          ))}
        </div>
      </fieldset>
      <p className='mt-4 min-h-[3lh] max-w-[58ch] text-[15px] leading-snug text-fg-muted sm:min-h-[2lh]'>
        The job post says: “{current.post}”
      </p>

      <div className='paper relative mt-5 flex-1 rounded-t-[3px] px-6 pt-8 pb-10 sm:px-11 sm:pt-11'>
        <div className='text-[1.65rem] font-bold leading-none text-[#1a365d]'>Alex Rivera</div>
        <div className='mt-2 text-[12.5px] text-[var(--paper-muted)]'>alex@example.com, Lisbon</div>
        <p key={job} className='mt-4 min-h-[2lh] max-w-[62ch] text-[13.5px] leading-snug'>
          {current.summary}
        </p>

        {SECTIONS.map((section) => {
          const entries = ENTRIES.filter((entry) => entry.section === section);
          return (
            <Collapsible key={section} on={entries.some((entry) => entry.jobs.includes(job))}>
              <div className='pt-5'>
                <div className='border-b border-[#1a365d]/45 pb-1 text-[13px] font-bold text-[#1a365d]'>{section}</div>
                {entries.map((entry, index) => (
                  <Collapsible key={index} on={entry.jobs.includes(job)}>
                    <div className='pt-2.5 text-[13.5px] leading-[1.5]'>
                      {entry.title && (
                        <div className='flex items-baseline justify-between gap-4'>
                          <span>
                            <span className='font-semibold'>{entry.title}</span>
                            {entry.place && <span className='text-[var(--paper-muted)]'>, {entry.place}</span>}
                          </span>
                          <span className='shrink-0 text-[12px] text-[var(--paper-muted)]'>{entry.dates}</span>
                        </div>
                      )}
                      {entry.lines.map((line) => (
                        <p key={line} className={cn(entry.title && 'mt-0.5')}>
                          {marked(line, ready ? job : null)}
                        </p>
                      ))}
                    </div>
                  </Collapsible>
                ))}
              </div>
            </Collapsible>
          );
        })}
      </div>
      <p aria-live='polite' className='sr-only'>
        {`The ${current.label} resume uses ${used} of the ${ENTRIES.length} entries in Alex’s profile.`}
      </p>
    </div>
  );
}

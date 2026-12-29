'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { Insights } from '@monolenz/types/entities';
import { PageHeader } from '@/app/components/dashboard/PageHeader';
import { VisitorChart } from '@/app/components/insights/VisitorChart';
import { createAccountApi } from '@/lib/api/account';
import { useApiClient } from '@/lib/hooks/useApiClient';
import { useBilling } from '@/lib/hooks/useBilling';

export default function InsightsPage() {
  const client = useApiClient();
  const api = useMemo(() => createAccountApi(client), [client]);
  const billing = useBilling(client);
  const [insights, setInsights] = useState<Insights | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    api.insights().then(setInsights, () => setFailed(true));
  }, [api]);

  const profile = insights?.daily.reduce((sum, day) => sum + day.profile, 0) ?? 0;
  const resumes = insights?.daily.reduce((sum, day) => sum + day.resumes, 0) ?? 0;

  return (
    <div className='h-full overflow-y-auto'>
      <PageHeader
        title='Insights'
        maxWidth='max-w-5xl'
        description={insights ? `Who opened your pages in the last ${insights.days} days` : 'Who opened your pages'}
      />
      <div className='max-w-5xl space-y-4 px-6 pb-12 md:px-10'>
        {failed ? (
          <p className='text-sm text-muted-foreground'>Could not load your insights. Reload the page.</p>
        ) : !insights ? (
          <div className='h-72 animate-pulse rounded-xl bg-secondary' />
        ) : (
          <>
            <section className='rounded-xl border bg-card p-5' aria-label='Visitors per day'>
              <dl className='mb-6 flex gap-10'>
                <Figure label='Public page' value={profile} />
                <Figure label='Shared resumes' value={resumes} />
              </dl>
              <VisitorChart daily={insights.daily} />
            </section>
            <div className='grid gap-4 md:grid-cols-2'>
              <Ranking
                title='Where they came from'
                empty='Nobody has opened your pages yet. Add your link to LinkedIn or your email signature.'
                rows={insights.sources.map((row) => ({ key: row.source, label: row.source, visitors: row.visitors }))}
              />
              <Ranking
                title='Shared resumes'
                empty='Share a resume to see here whether it was opened.'
                rows={insights.resumes.map((row) => ({
                  key: row.id,
                  label: row.name,
                  visitors: row.visitors,
                  href: `/dashboard/resumes/${row.id}`,
                }))}
              />
            </div>
            <p className='text-[12px] text-muted-foreground'>
              Each person counts once per page and day. Known crawlers and your own visits while signed in are left out.
              We store no cookies, addresses or names, so we cannot tell you who it was.
              {billing?.enabled && billing.plan === 'free' && (
                <>
                  {' '}
                  <Link href='/dashboard/settings#plan' className='underline'>
                    Pro shows more days
                  </Link>
                  .
                </>
              )}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className='text-[12px] text-muted-foreground'>{label}</dt>
      <dd className='text-3xl font-semibold tracking-tight'>{value.toLocaleString('en')}</dd>
    </div>
  );
}

function Ranking({
  title,
  empty,
  rows,
}: {
  title: string;
  empty: string;
  rows: { key: string; label: string; visitors: number; href?: string }[];
}) {
  return (
    <section className='rounded-xl border bg-card p-5' aria-label={title}>
      <h2 className='text-sm font-semibold'>{title}</h2>
      {rows.length === 0 ? (
        <p className='mt-2 text-[13px] text-muted-foreground'>{empty}</p>
      ) : (
        <ul className='mt-3 divide-y text-[13px]'>
          {rows.map((row) => (
            <li key={row.key} className='flex justify-between gap-4 py-2'>
              <span className='min-w-0 truncate'>
                {row.href ? (
                  <Link href={row.href} className='hover:underline'>
                    {row.label}
                  </Link>
                ) : (
                  row.label
                )}
              </span>
              <span className='tabular-nums'>{row.visitors}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

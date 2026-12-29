import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LegalPage } from '@/app/components/landing/LegalPage';
import { LEGAL } from '@/lib/site';

export const metadata: Metadata = { title: 'Imprint | Monolenz' };

export default function ImprintPage() {
  if (!LEGAL) notFound();
  return (
    <LegalPage title='Imprint'>
      <p className='whitespace-pre-line'>
        {LEGAL.name}
        {'\n'}
        {LEGAL.address}
      </p>
      <p>
        Email: <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>
      </p>
    </LegalPage>
  );
}

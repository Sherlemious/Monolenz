import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Download } from 'lucide-react';
import type { ResumeHeader, SharedResume } from '@monolenz/types/entities';
import type { ApiResponse } from '@monolenz/types/api';
import { MadeWithBadge } from '@/app/components/MadeWithBadge';
import { ProfileSections } from '@/app/components/profile/ProfileDocument';
import { VisitBeacon } from '@/app/components/VisitBeacon';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api/common';
import { createServerApiClient } from '@/lib/api/server';

interface PageProps {
  params: Promise<{ slug: string }>;
}

const loadResume = cache(async (slug: string): Promise<SharedResume | null> => {
  const client = await createServerApiClient();
  try {
    const response = await client.get<ApiResponse<SharedResume>>(`/api/v1/shared/${encodeURIComponent(slug)}`);
    return response.data ?? null;
  } catch (err) {
    if (err instanceof ApiError && err.is404()) return null;
    throw err;
  }
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const resume = await loadResume((await params).slug);
  return {
    title: resume ? `${resume.header.display_name} | Resume` : 'Resume not found | Monolenz',
    robots: { index: false, follow: false },
  };
}

export default async function SharedResumePage({ params }: PageProps) {
  const { slug } = await params;
  const resume = await loadResume(slug);
  if (!resume) notFound();

  return (
    <div className='min-h-screen bg-background text-foreground print:bg-white'>
      <VisitBeacon target={{ slug }} />
      <main className='mx-auto max-w-3xl px-5 sm:px-8 pt-10 sm:pt-16 pb-20 print:p-0'>
        <header className='flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between'>
          <div className='min-w-0'>
            <h1 className='font-serif text-[40px] leading-[1.05] tracking-[-0.01em] break-words'>
              {resume.header.display_name}
            </h1>
            <Contact header={resume.header} />
          </div>
          <Button asChild className='self-start print:hidden'>
            <a href={`/api/v1/shared/${slug}/pdf`} target='_blank' rel='noopener noreferrer'>
              <Download className='size-4' />
              PDF
            </a>
          </Button>
        </header>
        {resume.summary && (
          <p className='mt-8 max-w-2xl whitespace-pre-line text-[15px] leading-relaxed'>{resume.summary}</p>
        )}
        <div className='mt-12 print:mt-8'>
          <ProfileSections blocks={resume.blocks} />
        </div>
      </main>
      {resume.show_badge && (
        <footer className='print:hidden border-t'>
          <div className='mx-auto max-w-3xl px-5 sm:px-8 py-6 text-right text-xs text-muted-foreground'>
            <MadeWithBadge />
          </div>
        </footer>
      )}
    </div>
  );
}

function Contact({ header }: { header: ResumeHeader }) {
  const link = 'text-foreground underline underline-offset-4 decoration-border-strong hover:decoration-foreground';
  return (
    <ul className='mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[14px] text-muted-foreground'>
      {header.location && <li>{header.location}</li>}
      {header.email && (
        <li>
          <a className={link} href={`mailto:${header.email}`}>
            {header.email}
          </a>
        </li>
      )}
      {header.phone && (
        <li>
          <a className={link} href={`tel:${header.phone.replace(/[^\d+]/g, '')}`}>
            {header.phone}
          </a>
        </li>
      )}
      {header.links.map((item) => (
        <li key={item.url}>
          <a className={link} href={item.url} rel='noopener noreferrer nofollow' target='_blank'>
            {item.label}
          </a>
        </li>
      ))}
    </ul>
  );
}

import type { ReactNode } from 'react';

export function LegalPage({ title, updated, children }: { title: string; updated?: string; children: ReactNode }) {
  return (
    <article className='mx-auto max-w-2xl px-4 pt-32 pb-24 text-[15px] leading-relaxed sm:px-6 [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mt-10 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:mt-1.5 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5'>
      <h1 className='font-serif text-[44px] leading-[1.05] tracking-[-0.01em]'>{title}</h1>
      {updated && <p className='text-sm text-fg-muted'>Last updated {updated}</p>}
      {children}
    </article>
  );
}

import { Plus } from 'lucide-react';
import { SectionHeading } from './SectionHeading';

const faqs = [
  {
    q: 'What is Monolenz?',
    a: 'A single place to keep your professional profile — work, education, skills, projects and more — and publish it as a live page at your own URL.',
  },
  {
    q: 'How do I get a resume out of it?',
    a: 'Compose a named resume from your profile, pick a template, and download a PDF or share a link. When you send one, log the role under Applications so the follow-up stays next to the resume.',
  },
  {
    q: 'Can I keep some things private?',
    a: 'Yes. Any entry can be hidden from your public page while staying in your editor, so you can publish it later.',
  },
  {
    q: 'What happens when I edit my profile?',
    a: 'Each save creates a new version. Previous versions are never overwritten, and your public page shows the latest one.',
  },
  {
    q: 'Do I have to type everything in again?',
    a: 'No. Import a JSON Resume file, or upload a PDF or Word document where AI import is available. You check every entry before it is saved.',
  },
  {
    q: 'Can I leave and take my data with me?',
    a: 'Yes. Export your profile as JSON Resume, download everything you have entered as one file, or delete your account in Settings at any time.',
  },
  {
    q: 'Which languages can a resume be in?',
    a: 'Resume PDFs support Latin, Cyrillic, Greek and Arabic letters. Chinese, Japanese, Korean, Hebrew and Indic scripts are not supported yet, and the layout always reads from left to right.',
  },
];

export default function FAQ() {
  return (
    <section id='faq' className='scroll-mt-20 border-t border-border'>
      <div className='mx-auto grid max-w-[1200px] gap-12 px-4 sm:px-6 py-20 md:grid-cols-[1fr_1.4fr] md:py-28'>
        <SectionHeading
          eyebrow='FAQ'
          title='Questions, answered.'
          description='Anything else? Create a free account and look around — it takes under a minute.'
        />
        <div className='divide-y divide-border border-y border-border'>
          {faqs.map((f) => (
            <details key={f.q} className='group py-5 [&_summary::-webkit-details-marker]:hidden'>
              <summary className='flex cursor-pointer list-none items-center justify-between gap-4 text-left text-[15px] font-medium'>
                {f.q}
                <Plus className='size-4 shrink-0 text-fg-muted transition-transform duration-200 group-open:rotate-45' />
              </summary>
              <p className='mt-3 pr-8 text-sm leading-relaxed text-fg-muted'>{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

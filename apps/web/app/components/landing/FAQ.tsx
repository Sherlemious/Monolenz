import { Plus } from 'lucide-react';

const faqs = (aiAvailable: boolean) => [
  {
    q: 'What is Monolenz?',
    a: 'A single place to keep your work history, from jobs and education to skills and projects. You turn it into a public page, resumes and cover letters, and keep track of where you applied.',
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
    a: aiAvailable
      ? 'No. Upload the PDF or Word file you have, or a JSON Resume file. You check every entry before it is saved.'
      : 'If your current tool exports JSON Resume, you can import that file and check every entry before it is saved. Otherwise yes, but only once.',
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

export default function FAQ({ aiAvailable }: { aiAvailable: boolean }) {
  return (
    <section id='faq' className='scroll-mt-16 border-t border-border-strong'>
      <div className='mx-auto grid grid-cols-1 max-w-[1240px] gap-x-16 gap-y-10 px-4 py-24 sm:px-6 md:py-32 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]'>
        <h2 className='display max-w-[12ch] text-[clamp(2.25rem,1.5rem+2.8vw,3.75rem)]'>Questions people ask</h2>
        <div className='divide-y divide-border-strong border-y border-border-strong'>
          {faqs(aiAvailable).map((f) => (
            <details key={f.q} className='group py-5 [&_summary::-webkit-details-marker]:hidden'>
              <summary className='flex cursor-pointer list-none items-center justify-between gap-4 text-left text-lg font-medium'>
                {f.q}
                <Plus className='size-4 shrink-0 text-fg-muted transition-transform duration-200 group-open:rotate-45' />
              </summary>
              <p className='mt-3 pr-8 max-w-[65ch] leading-relaxed text-fg-muted'>{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

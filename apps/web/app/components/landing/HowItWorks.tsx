import { PenLine, Globe, FileText, Briefcase } from 'lucide-react';
import { SectionHeading } from './SectionHeading';

const steps = [
  {
    n: '01',
    icon: PenLine,
    title: 'Write it once',
    body: 'Add your experience, education, skills and more in a focused editor. Every save is kept as its own snapshot.',
  },
  {
    n: '02',
    icon: Globe,
    title: 'Publish your page',
    body: 'Pick a username and your profile goes live at your own URL. Hide anything you are not ready to show.',
  },
  {
    n: '03',
    icon: FileText,
    title: 'Export a resume',
    body: 'Pick the entries that belong on this version, choose a template, and download a PDF that stays tied to your profile.',
  },
  {
    n: '04',
    icon: Briefcase,
    title: 'Track where it went',
    body: 'Log each role, the resume you sent, and the date you need to follow up. Drag a card when the status changes.',
  },
];

export default function HowItWorks() {
  return (
    <section id='how-it-works' className='scroll-mt-20 border-t border-border'>
      <div className='mx-auto max-w-[1200px] px-4 sm:px-6 py-20 md:py-28'>
        <SectionHeading
          eyebrow='How it works'
          title={
            <>
              From scattered files to <span className='font-serif font-normal italic'>one</span> source of truth.
            </>
          }
          description='No more hunting for the latest resume, or updating the same job in four different places.'
        />

        <ol className='mt-14 grid gap-px overflow-hidden rounded-xl border border-border bg-border md:grid-cols-2 xl:grid-cols-4'>
          {steps.map((s) => (
            <li key={s.n} className='relative bg-surface p-6 sm:p-8'>
              <div className='flex items-center justify-between'>
                <span className='inline-flex size-10 items-center justify-center rounded-lg border border-border bg-secondary'>
                  <s.icon className='size-[18px]' />
                </span>
                <span className='font-mono text-xs text-fg-subtle'>{s.n}</span>
              </div>
              <h3 className='mt-8 text-lg font-semibold tracking-[-0.01em]'>{s.title}</h3>
              <p className='mt-2 text-sm leading-relaxed text-fg-muted'>{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

import type { ReactNode } from 'react';
import Image from 'next/image';
import { SITE_HOST } from '@/lib/onboarding-draft';

function Line({ w, strong }: { w: string; strong?: boolean }) {
  return (
    <span
      className={`block h-1 rounded-full ${strong ? 'bg-[#1a365d]' : 'bg-[var(--paper-line)]'}`}
      style={{ width: w }}
    />
  );
}

/** Heights of a week of visits. Drawn as an example, not anyone's numbers. */
const VISITS = [18, 34, 26, 58, 44, 100, 72];

/**
 * The logo as a layout: one point on the left, four lines to what comes out of it.
 * The lines fade in the same steps as in the mark, and the first one ends in lime.
 */
export default function OneProfile({ aiAvailable }: { aiAvailable: boolean }) {
  const outputs: { title: string; body: string; art: ReactNode }[] = [
    {
      title: 'A public page',
      body: `Yours at ${SITE_HOST}/yourname. Save a change and the page is up to date. Entries you hide stay hidden.`,
      art: (
        <div className='paper w-full rounded-[3px] p-3'>
          <span className='block font-serif text-lg leading-none'>Alex Rivera</span>
          <span className='mt-3 block space-y-1.5'>
            <Line w='82%' />
            <Line w='64%' />
          </span>
        </div>
      ),
    },
    {
      title: 'Resumes as PDF',
      body: 'Choose the entries, write a summary, pick a template. The text in the file stays real text, so application systems can read it.',
      art: (
        <div className='paper mx-auto w-[4.6rem] space-y-1.5 rounded-[2px] px-2.5 py-3'>
          <Line w='70%' strong />
          <Line w='46%' />
          <span className='block h-1' />
          <Line w='100%' />
          <Line w='88%' />
          <Line w='94%' />
          <Line w='60%' />
        </div>
      ),
    },
    {
      title: 'A link to one resume',
      body: 'Send a link instead of an attachment. See how many people opened it, and switch it off when the search is over.',
      art: (
        <div className='flex h-16 w-full items-end gap-1.5' aria-hidden>
          {VISITS.map((height, index) => (
            <span key={index} className='flex-1 rounded-t-[2px] bg-foreground/70' style={{ height: `${height}%` }} />
          ))}
        </div>
      ),
    },
    {
      title: 'Cover letters',
      body: `They carry the same name and contact details as your resume, and download as a matching PDF.${
        aiAvailable ? ' Start from a draft based on the job post, or from an empty page.' : ''
      }`,
      art: (
        <div className='paper mx-auto w-[4.6rem] space-y-1.5 rounded-[2px] px-2.5 py-3'>
          <Line w='70%' strong />
          <span className='block h-1' />
          <Line w='40%' />
          <Line w='100%' />
          <Line w='96%' />
          <Line w='78%' />
          <Line w='30%' />
        </div>
      ),
    },
  ];
  const opacity = [0.9, 0.7, 0.5, 0.35];

  return (
    <section id='how-it-works' className='scroll-mt-16'>
      <div className='mx-auto max-w-[1240px] px-4 py-24 sm:px-6 md:py-32'>
        <h2 className='display text-[clamp(2.25rem,1.5rem+2.8vw,3.75rem)]'>
          Enter it once.
          <br />
          Use it in four places.
        </h2>

        <div className='mt-14 lg:mt-10 lg:grid lg:grid-cols-[17rem_minmax(5rem,11rem)_minmax(0,1fr)]'>
          <div className='relative self-center'>
            <div className='paper w-full max-w-[17rem] rounded-[3px] p-5'>
              <Image src='/logos/mark/mark-on-light.svg' alt='' width={30} height={30} unoptimized />
              <h3 className='mt-4 text-lg font-semibold'>Your profile</h3>
              <p className='mt-1.5 text-[15px] leading-relaxed text-[var(--paper-muted)]'>
                Jobs, education, skills, projects, certifications, languages, volunteering and awards.
              </p>
            </div>
            <p className='mt-5 max-w-[17rem] text-[15px] lg:absolute lg:top-full leading-relaxed text-fg-muted'>
              {aiAvailable
                ? 'Already have a resume? Upload the PDF or Word file and check what we read before it is saved.'
                : 'Coming from another tool? Import a JSON Resume file and check it before it is saved.'}
            </p>
          </div>

          <svg
            viewBox='0 0 100 400'
            preserveAspectRatio='none'
            aria-hidden
            className='hidden h-full w-full text-foreground lg:block'
          >
            {opacity.map((value, index) => (
              <line
                key={value}
                x1='0'
                y1='200'
                x2='100'
                y2={50 + index * 100}
                stroke='currentColor'
                strokeWidth='3'
                strokeOpacity={value}
                strokeLinecap='round'
                vectorEffect='non-scaling-stroke'
              />
            ))}
          </svg>

          <ul className='mt-10 border-l-[3px] border-foreground/50 lg:mt-0 lg:grid lg:grid-rows-4 lg:border-l-0'>
            {outputs.map((output, index) => (
              <li
                key={output.title}
                className='relative grid items-center gap-x-10 gap-y-4 py-6 pl-8 sm:grid-cols-[minmax(0,1fr)_9rem] lg:min-h-[10.5rem] lg:py-4'
              >
                <span
                  aria-hidden
                  className={`absolute top-1/2 -left-[2px] size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-foreground lg:left-0 ${
                    index === 0 ? 'bg-[var(--marker)]' : 'bg-background'
                  }`}
                />
                <div>
                  <h3 className='text-xl font-semibold tracking-[-0.015em]'>{output.title}</h3>
                  <p className='mt-1.5 max-w-[52ch] leading-relaxed text-fg-muted'>{output.body}</p>
                </div>
                <div aria-hidden className='hidden sm:block'>
                  {output.art}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

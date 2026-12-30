import { SITE_HOST } from '@/lib/onboarding-draft';
import { ClaimAddress } from './ClaimAddress';
import { ResumeDemo } from './ResumeDemo';

export default function HeroSection() {
  return (
    <section className='overflow-hidden border-b border-border-strong pt-28 lg:pt-32'>
      <div className='mx-auto grid max-w-[1240px] grid-cols-1 gap-x-16 gap-y-14 px-4 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]'>
        <div className='lg:pt-10 lg:pb-24'>
          <h1 className='display text-[clamp(3rem,1.6rem+5.2vw,5.5rem)]'>
            <span className='block'>One career.</span> <span className='block'>A resume for every job.</span>
          </h1>
          <p className='mt-7 max-w-[44ch] text-lg leading-relaxed text-fg-muted'>
            Write down everything you have done once. For each application, choose the parts that matter and send them
            as a PDF or a link.
          </p>
          <div className='mt-9'>
            <ClaimAddress host={SITE_HOST} />
          </div>
        </div>
        <div className='lg:h-[46rem]'>
          <ResumeDemo />
        </div>
      </div>
    </section>
  );
}

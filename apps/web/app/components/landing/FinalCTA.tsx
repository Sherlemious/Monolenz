import { SITE_HOST } from '@/lib/onboarding-draft';
import { ClaimAddress } from './ClaimAddress';

export default function FinalCTA() {
  return (
    <section className='border-t border-border-strong'>
      <div className='mx-auto grid grid-cols-1 max-w-[1240px] items-end gap-x-16 gap-y-10 px-4 py-24 sm:px-6 md:py-32 lg:grid-cols-2'>
        <h2 className='display max-w-[13ch] text-[clamp(2.75rem,1.6rem+4.4vw,5rem)]'>See if your name is free</h2>
        <ClaimAddress host={SITE_HOST} />
      </div>
    </section>
  );
}

import Link from 'next/link';
import { Check } from 'lucide-react';
import { billingService, isLlmConfigured } from 'api/core';
import type { BillingOffer } from '@monolenz/types/entities';
import { Button } from '@/components/ui/button';
import { formatPrice, planFeatures } from '@/lib/billing';
import { cn } from '@/lib/utils';

export default async function PricingSection() {
  const offer = await billingService.getOffer().catch((): BillingOffer => ({ enabled: false, prices: [] }));
  const monthly = offer.prices.find((price) => price.interval === 'month');
  const yearly = offer.prices.find((price) => price.interval === 'year');
  const main = monthly ?? yearly;
  // Without a price to show, there is nothing honest to sell yet.
  const onSale = offer.enabled && Boolean(main);

  return (
    <section id='pricing' className='scroll-mt-16 border-t border-border-strong'>
      <div className='mx-auto max-w-[1240px] px-4 py-24 sm:px-6 md:py-32'>
        <div className='max-w-[46rem]'>
          <h2 className='display max-w-[14ch] text-[clamp(2.25rem,1.5rem+2.8vw,3.75rem)]'>
            {onSale ? 'Free to keep. Pro while you apply.' : 'Free for now'}
          </h2>
          <p className='mt-6 max-w-[56ch] text-lg leading-relaxed text-fg-muted'>
            {onSale
              ? 'Your profile, public page and resumes cost nothing. Upgrade for a job search and cancel when you have the job.'
              : 'Everything in Monolenz is free while we get paid plans ready. The free plan stays.'}
          </p>
        </div>

        <div className='mt-14 grid gap-5 md:grid-cols-2 md:items-start'>
          <Plan
            name='Free'
            price={main ? formatPrice({ ...main, amount: 0 }) : '$0'}
            note='No card needed'
            features={planFeatures('free', isLlmConfigured())}
          >
            <Button size='lg' variant='outline' className='w-full border-border-strong bg-transparent' asChild>
              <Link href='/signup'>Create my page</Link>
            </Button>
          </Plan>
          <Plan
            name='Pro'
            price={onSale && main ? formatPrice(main) : null}
            per={main?.interval}
            note={
              !onSale
                ? 'Included for everyone until Pro is on sale'
                : monthly && yearly
                  ? `or ${formatPrice(yearly)} per year`
                  : 'Cancel any time'
            }
            features={planFeatures('pro', isLlmConfigured())}
            highlight
          >
            <Button
              size='lg'
              className='w-full bg-[var(--paper-ink)] text-white hover:bg-[var(--paper-ink)]/85'
              asChild
            >
              <Link href='/signup'>{onSale ? 'Start free, upgrade later' : 'Try it now'}</Link>
            </Button>
          </Plan>
        </div>
      </div>
    </section>
  );
}

function Plan({
  name,
  price,
  per,
  note,
  features,
  highlight,
  children,
}: {
  name: string;
  price: string | null;
  per?: string;
  note: string;
  features: string[];
  highlight?: boolean;
  children: React.ReactNode;
}) {
  const muted = highlight ? 'text-[var(--paper-muted)]' : 'text-fg-muted';
  return (
    <div
      className={cn('flex h-full flex-col rounded-[3px] p-7 sm:p-9', highlight ? 'paper' : 'ring-1 ring-border-strong')}
    >
      <h3 className='text-xl font-semibold'>
        {highlight ? (
          <span className='marker' data-on='true'>
            {name}
          </span>
        ) : (
          name
        )}
      </h3>
      <div className='mt-5 flex items-baseline gap-2'>
        <span className='display text-6xl'>{price ?? 'Soon'}</span>
        {price && per && <span className={muted}>per {per}</span>}
      </div>
      <p className={cn('mt-2', muted)}>{note}</p>
      <ul className='mt-7 mb-9 space-y-3'>
        {features.map((feature) => (
          <li key={feature} className='flex items-start gap-3'>
            <Check className='mt-1 size-4 shrink-0' aria-hidden />
            {feature}
          </li>
        ))}
      </ul>
      <div className='mt-auto'>{children}</div>
    </div>
  );
}

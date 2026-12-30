import Link from 'next/link';
import { Check } from 'lucide-react';
import { billingService, isLlmConfigured } from 'api/core';
import type { BillingOffer } from '@monolenz/types/entities';
import { Button } from '@/components/ui/button';
import { formatPrice, planFeatures } from '@/lib/billing';
import { SectionHeading } from './SectionHeading';

export default async function PricingSection() {
  const offer = await billingService.getOffer().catch((): BillingOffer => ({ enabled: false, prices: [] }));
  const monthly = offer.prices.find((price) => price.interval === 'month');
  const yearly = offer.prices.find((price) => price.interval === 'year');
  const main = monthly ?? yearly;
  // Without a price to show, there is nothing honest to sell yet.
  const onSale = offer.enabled && Boolean(main);

  return (
    <section id='pricing' className='scroll-mt-20 border-t border-border'>
      <div className='mx-auto max-w-[1200px] px-4 sm:px-6 py-20 md:py-28'>
        <SectionHeading
          align='center'
          eyebrow='Pricing'
          title={onSale ? 'Free to keep. Pro when you are applying.' : 'Free for now.'}
          description={
            onSale
              ? 'Your profile, public page and resumes cost nothing. Upgrade for a job search, cancel when you have the job.'
              : 'Everything in Monolenz is free while we get paid plans ready. The free plan stays.'
          }
        />

        <div className='mx-auto mt-14 grid max-w-4xl gap-4 md:grid-cols-2'>
          <Plan
            name='Free'
            price={main ? formatPrice({ ...main, amount: 0 }) : '$0'}
            note='No card needed'
            features={planFeatures('free', isLlmConfigured())}
          >
            <Button size='lg' variant={onSale ? 'outline' : 'default'} className='w-full' asChild>
              <Link href='/signup'>Create your profile</Link>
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
            <Button size='lg' variant={onSale ? 'default' : 'outline'} className='w-full' asChild>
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
  return (
    <div
      className={`flex flex-col rounded-xl border bg-surface p-7 ${highlight ? 'border-accent-border shadow-[var(--shadow-2)]' : 'border-border'}`}
    >
      <h3 className='text-lg font-semibold'>{name}</h3>
      <div className='mt-5 flex items-baseline gap-1.5'>
        <span className='text-5xl font-semibold tracking-[-0.04em]'>{price ?? 'Soon'}</span>
        {price && per && <span className='text-sm text-fg-muted'>per {per}</span>}
      </div>
      <p className='mt-2 text-sm text-fg-muted'>{note}</p>
      <ul className='mt-7 mb-8 space-y-3 text-sm'>
        {features.map((feature) => (
          <li key={feature} className='flex items-start gap-2.5'>
            <Check className='mt-0.5 size-4 shrink-0 text-accent-ml' aria-hidden />
            {feature}
          </li>
        ))}
      </ul>
      <div className='mt-auto'>{children}</div>
    </div>
  );
}

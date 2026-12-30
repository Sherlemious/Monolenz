import type { Metadata } from 'next';
import { isLlmConfigured } from 'api/core';
import HeroSection from '@/app/components/landing/Hero';
import OneProfile from '@/app/components/landing/OneProfile';
import Tracking from '@/app/components/landing/Tracking';
import Ownership from '@/app/components/landing/Ownership';
import PricingSection from '@/app/components/landing/Pricing';
import FAQ from '@/app/components/landing/FAQ';
import FinalCTA from '@/app/components/landing/FinalCTA';

export const metadata: Metadata = {
  title: 'Monolenz | One career, a resume for every job',
  alternates: { canonical: '/' },
};

// Prices come from Stripe at request time; the build has no access to it.
export const dynamic = 'force-dynamic';

export default function Page() {
  const aiAvailable = isLlmConfigured();
  return (
    <>
      <HeroSection />
      <OneProfile aiAvailable={aiAvailable} />
      <Tracking />
      <Ownership />
      <PricingSection />
      <FAQ aiAvailable={aiAvailable} />
      <FinalCTA />
    </>
  );
}

import { Instrument_Sans } from 'next/font/google';
import LandingHeader from '@/app/components/landing/LandingHeader';
import LandingFooter from '@/app/components/landing/LandingFooter';
import './marketing.css';

const display = Instrument_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-display',
  axes: ['wdth'],
});

export default function MarketingLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className={`marketing relative min-h-screen ${display.variable}`}>
      <LandingHeader />
      <main>{children}</main>
      <LandingFooter />
    </div>
  );
}

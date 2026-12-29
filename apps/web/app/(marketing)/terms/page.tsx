import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LegalPage } from '@/app/components/landing/LegalPage';
import { LEGAL } from '@/lib/site';

export const metadata: Metadata = { title: 'Terms | Monolenz' };

// A starting point in plain language. Have it reviewed before taking payments.
export default function TermsPage() {
  if (!LEGAL) notFound();
  return (
    <LegalPage title='Terms' updated='29 December 2026'>
      <p>These terms apply between you and {LEGAL.name} when you use Monolenz.</p>

      <h2>Your account</h2>
      <p>
        You need to be at least 16 years old and use an email address that belongs to you. Keep your password to
        yourself, and tell us if you think someone else is using your account.
      </p>

      <h2>Your content</h2>
      <p>
        What you enter stays yours. You allow us to store it, and to show it to others where you publish it. Do not
        publish other people&apos;s personal data without their permission, pretend to be someone else, or upload
        anything unlawful. We may remove such content and close the account behind it.
      </p>

      <h2>AI features</h2>
      <p>
        AI drafts can be wrong or incomplete. Read them before you use them: you are responsible for what you send to an
        employer. We cannot promise that using Monolenz leads to an interview or a job.
      </p>

      <h2>Pro</h2>
      <ul>
        <li>The price and what is included are shown before you order. Payments are handled by Stripe.</li>
        <li>A subscription renews for the same period until you cancel. You can cancel at any time in Settings.</li>
        <li>After you cancel, Pro stays active until the end of the period you have paid for.</li>
        <li>Your content stays when Pro ends. The limits of the free plan apply again.</li>
        <li>We tell you by email before a price change, early enough for you to cancel first.</li>
      </ul>

      <h2>Right of withdrawal</h2>
      <p>
        If you are a consumer in the EU, you can withdraw from a subscription within 14 days of ordering without giving
        a reason. An email to <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a> is enough. We then return what you
        paid, using the same payment method, within 14 days. If you asked us to start during those 14 days, we may keep
        a share for the days you used.
      </p>

      <h2>Availability and liability</h2>
      <p>
        We work to keep Monolenz available and your data safe, but cannot rule out interruptions. We are liable without
        limit for intent, gross negligence and injury to life, body or health. For slight negligence we are liable only
        for breaches of essential duties, and only for damage that is typical and foreseeable. Rights you have as a
        consumer under mandatory law are not affected.
      </p>

      <h2>Ending the contract</h2>
      <p>
        You can delete your account at any time in Settings. We can end the contract with 30 days&apos; notice, or
        immediately if you seriously break these terms. If we end it early without such a reason, we refund the unused
        part of what you paid.
      </p>
    </LegalPage>
  );
}

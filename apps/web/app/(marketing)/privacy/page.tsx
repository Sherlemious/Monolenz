import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LegalPage } from '@/app/components/landing/LegalPage';
import { LEGAL } from '@/lib/site';

export const metadata: Metadata = { title: 'Privacy | Monolenz' };

// Describes what the code does. Change it together with the code, and have it reviewed before launch.
export default function PrivacyPage() {
  if (!LEGAL) notFound();
  return (
    <LegalPage title='Privacy' updated='29 December 2026'>
      <p>
        {LEGAL.name} runs Monolenz and is responsible for your data. The address is in the{' '}
        <a href='/imprint'>imprint</a>; for anything about your data, write to{' '}
        <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>.
      </p>

      <h2>What we store when you have an account</h2>
      <ul>
        <li>Your email address and a hash of your password. We cannot read the password itself.</li>
        <li>What you enter: profile, resumes, cover letters, applications and notes, including earlier versions.</li>
        <li>How many AI actions you used in a month.</li>
        <li>If you subscribe: your customer number at Stripe and the state of your subscription, not your card.</li>
      </ul>
      <p>We need this to provide the service you signed up for (Art. 6(1)(b) GDPR).</p>

      <h2>What others can see</h2>
      <p>
        Your public page shows your profile and every entry you have not hidden. A shared resume shows that resume,
        including your contact details, to anyone who has its link. Everything else is visible only to you.
      </p>

      <h2>When you visit a public page</h2>
      <p>
        We count visits so the owner of the page can see how many people opened it. For that we store the day, the name
        of the website you came from, and a code calculated from your address and browser that changes every day. It
        cannot be used to follow you to another page or day, and the owner sees only totals. We delete these records
        after about three months. The basis is our interest and the owner&apos;s in knowing whether a page is read (Art.
        6(1)(f) GDPR).
      </p>
      <p>
        To stop abuse we count requests per network address for a short time. Our hosting provider also processes your
        address to deliver the page.
      </p>

      <h2>Cookies</h2>
      <p>
        We set one cookie, to keep you signed in. Your browser also remembers settings such as the dark theme. We use no
        advertising or tracking cookies.
      </p>

      <h2>Who processes data for us</h2>
      <ul>
        <li>Cloudflare: hosting and delivery.</li>
        <li>Neon: database.</li>
        <li>Resend: emails about your account and the reminders you choose to get.</li>
        <li>Stripe: payments, if you subscribe.</li>
        <li>
          An AI provider: only when you use an AI feature. It receives the job post and the resume text needed for that
          one request.
        </li>
        <li>PostHog: usage statistics, without cookies and without the content you enter.</li>
      </ul>
      <p>
        Some of these companies are in the United States or use servers there. Transfers rely on the EU-US Data Privacy
        Framework or the EU standard contractual clauses.
      </p>

      <h2>How long we keep it</h2>
      <p>
        Until you delete it. Deleting your account in Settings removes your data from our database at once; backups are
        overwritten after a limited time. Stripe keeps invoices for as long as tax law requires.
      </p>

      <h2>Your rights</h2>
      <p>
        You can download everything you entered, correct it, or delete your account in Settings. You also have the right
        to restrict or object to processing, and to complain to a data protection authority.
      </p>
    </LegalPage>
  );
}

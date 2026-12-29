import type { Metadata } from 'next';
import { verifyEmail } from '@/app/(auth)/actions';
import { EmailTokenForm } from '@/app/components/auth/EmailTokenForm';

export const metadata: Metadata = {
  title: 'Confirm your email | Monolenz',
  robots: { index: false },
  referrer: 'no-referrer',
};

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  return (
    <EmailTokenForm
      token={typeof token === 'string' ? token : ''}
      action={verifyEmail}
      title='Confirm your email'
      description='One click, and we know the address is yours.'
      button='Confirm my email'
      done='Your email address is confirmed.'
    />
  );
}

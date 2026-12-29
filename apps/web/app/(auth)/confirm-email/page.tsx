import type { Metadata } from 'next';
import { confirmEmailChange } from '@/app/(auth)/actions';
import { EmailTokenForm } from '@/app/components/auth/EmailTokenForm';

export const metadata: Metadata = {
  title: 'Use this address | Monolenz',
  robots: { index: false },
  referrer: 'no-referrer',
};

export default async function ConfirmEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  return (
    <EmailTokenForm
      token={typeof token === 'string' ? token : ''}
      action={confirmEmailChange}
      title='Use this address'
      description='From now on you will sign in with this email address.'
      button='Change my email'
      done='Your email address has been changed. Sign in with the new one from now on.'
    />
  );
}

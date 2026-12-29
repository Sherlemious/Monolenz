import LoginForm from '@/app/components/auth/LoginForm';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ ended?: string }> }) {
  const { ended } = await searchParams;
  return <LoginForm notice={ended ? 'This session has ended. Please sign in again.' : undefined} />;
}

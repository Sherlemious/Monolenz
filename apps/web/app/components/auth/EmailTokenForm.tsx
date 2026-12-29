'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import type { AuthActionState } from '@/app/(auth)/actions';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export function EmailTokenForm({
  token,
  action,
  title,
  description,
  button,
  done,
}: {
  token: string;
  action: (state: AuthActionState, formData: FormData) => Promise<AuthActionState>;
  title: string;
  description: string;
  button: string;
  done: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <Card className='w-full max-w-sm bg-transparent border-0 shadow-none rounded-none py-0 gap-0'>
      <CardHeader className='px-0 pt-0 pb-7 gap-1.5'>
        <CardTitle className='font-serif text-[36px] font-normal leading-[1.05] tracking-[-0.01em]'>
          {state.success ? 'All set' : title}
        </CardTitle>
        <CardDescription>{state.success ? done : description}</CardDescription>
      </CardHeader>
      <CardContent className='px-0 pb-0'>
        {state.error && (
          <div
            role='alert'
            className='mb-4 rounded-md border border-danger-border bg-danger-soft px-3 py-2 text-[13px] text-destructive'
          >
            {state.error}
          </div>
        )}
        {state.success ? (
          <Button className='w-full' asChild>
            <Link href='/dashboard'>Continue to Monolenz</Link>
          </Button>
        ) : (
          <form action={formAction}>
            <input type='hidden' name='token' value={token} />
            <Button type='submit' className='w-full' disabled={pending}>
              {pending ? 'One moment…' : button}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

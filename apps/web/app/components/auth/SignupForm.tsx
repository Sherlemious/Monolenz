'use client';

import { useActionState, useEffect, useState } from 'react';
import { useFormStatus } from 'react-dom';
import Link from 'next/link';
import { signup, type AuthActionState as SignupActionState } from '@/app/(auth)/actions';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { SITE_HOST, rememberedUsername } from '@/lib/onboarding-draft';
import { LEGAL } from '@/lib/site';
import { Button } from '@/components/ui/button';

function SubmitButton({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type='submit' disabled={pending} className='mt-2 w-full'>
      {pending ? pendingLabel : label}
    </Button>
  );
}

const initialState: SignupActionState = {};

export default function SignupForm() {
  const [state, formAction] = useActionState(signup, initialState);
  const [username, setUsername] = useState<string | null>(null);
  useEffect(() => setUsername(rememberedUsername()), []);

  return (
    <Card className='w-full max-w-sm bg-transparent border-0 shadow-none rounded-none py-0 gap-0'>
      <CardHeader className='px-0 pt-0 pb-7 gap-1.5'>
        <CardTitle className='font-serif text-[36px] font-normal leading-[1.05] tracking-[-0.01em]'>
          Create account
        </CardTitle>
        <CardDescription className='break-words'>
          {username ? (
            <>
              For your page at {SITE_HOST}/<strong className='font-medium text-foreground'>{username}</strong>
            </>
          ) : (
            'Get started with Monolenz'
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className='px-0 pb-0'>
        {state?.error && (
          <div
            role='alert'
            className='mb-4 rounded-md border border-danger-border bg-danger-soft px-3 py-2 text-[13px] text-destructive'
          >
            {state.error}
          </div>
        )}

        <form action={formAction} className='grid gap-4'>
          <div className='grid gap-2'>
            <Label htmlFor='email'>Email</Label>
            <Input id='email' name='email' type='email' required className='h-10' />
          </div>

          <div className='grid gap-2'>
            <Label htmlFor='password'>Password</Label>
            <PasswordInput
              id='password'
              name='password'
              autoComplete='new-password'
              minLength={8}
              required
              className='h-10'
            />
            <p className='text-[12px] text-muted-foreground'>At least 8 characters.</p>
          </div>

          <SubmitButton label='Sign up' pendingLabel='Creating...' />
          {LEGAL && (
            <p className='text-[12px] text-muted-foreground'>
              By signing up you accept the{' '}
              <Link href='/terms' target='_blank' className='underline'>
                terms
              </Link>
              . The{' '}
              <Link href='/privacy' target='_blank' className='underline'>
                privacy policy
              </Link>{' '}
              says what we do with your data.
            </p>
          )}

          <div className='mt-3 text-[13px] text-muted-foreground'>
            Already have an account?{' '}
            <Link href='/login' className='text-foreground underline'>
              Sign in
            </Link>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

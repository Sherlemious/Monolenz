'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { toast } from 'sonner';
import type { BillingInterval, BillingOverview } from '@monolenz/types/entities';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { createAccountApi } from '@/lib/api/account';
import type { ApiClient } from '@/lib/api/common';
import { createProfileApi } from '@/lib/api/profile';
import { toastApiError } from '@/lib/api/toast';
import { formatPrice, planFeatures } from '@/lib/billing';
import { SettingsCard, Toggle } from './SettingsCard';

function statusLine({ subscription }: BillingOverview): string | null {
  if (!subscription) return null;
  const end = subscription.current_period_end
    ? new Date(subscription.current_period_end).toLocaleDateString('en', { dateStyle: 'long' })
    : null;
  if (subscription.status === 'past_due') return 'Your last payment failed. Update your payment details to keep Pro.';
  if (!end) return null;
  if (subscription.cancel_at_period_end) return `Pro ends on ${end}. You will not be charged again.`;
  if (subscription.status === 'trialing') return `Your trial runs until ${end}.`;
  return `Renews on ${end}.`;
}

export function PlanSection({ client }: { client: ApiClient }) {
  const api = useMemo(() => createAccountApi(client), [client]);
  const [billing, setBilling] = useState<BillingOverview | null>(null);
  const [failed, setFailed] = useState(false);
  const [badgeHidden, setBadgeHidden] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const url = new URL(window.location.href);
    const checkout = url.searchParams.get('checkout');
    try {
      if (checkout) {
        url.searchParams.delete('checkout');
        window.history.replaceState(null, '', url);
        const overview = await api.syncCheckout(checkout);
        setBilling(overview);
        if (overview.plan === 'pro') toast.success('Welcome to Pro');
        else toast.info('Your payment is still being processed. This page will show Pro once it is through.');
      } else {
        setBilling(await api.billing());
      }
    } catch (err) {
      if (!checkout) return setFailed(true);
      toastApiError(err, 'We could not confirm your payment yet. Reload this page in a minute.');
      setBilling(await api.billing().catch(() => null));
    }
  }, [api]);

  useEffect(() => {
    void load();
    createProfileApi(client)
      .getMyProfile()
      .then((profile) => setBadgeHidden(profile ? Boolean(profile.hide_badge) : null))
      .catch(() => undefined);
  }, [client, load]);

  async function leaveFor(getUrl: () => Promise<string>, fallback: string) {
    setBusy(true);
    try {
      window.location.assign(await getUrl());
    } catch (err) {
      toastApiError(err, fallback);
      setBusy(false);
    }
  }

  async function changeBadge(hidden: boolean) {
    const previous = badgeHidden;
    setBadgeHidden(hidden);
    try {
      await api.setBadgeHidden(hidden);
      toast.success(hidden ? 'Badge removed from your public pages' : 'Badge shown on your public pages');
    } catch (err) {
      setBadgeHidden(previous);
      toastApiError(err, 'Could not save this');
    }
  }

  if (failed) return <SettingsCard id='plan' title='Plan' description='Could not load your plan. Reload the page.' />;
  if (!billing) return <SettingsCard id='plan' title='Plan' description='Loading…' />;

  const { limits, usage } = billing;
  const isPro = billing.plan === 'pro';
  const subscribe = (interval: BillingInterval) =>
    leaveFor(() => api.checkoutUrl(interval), 'Could not open the checkout');

  return (
    <SettingsCard id='plan' title='Plan' description={statusLine(billing)}>
      {billing.enabled && (
        <div className='mb-4'>
          <Badge variant={isPro ? 'accent' : 'default'}>{isPro ? 'Pro' : 'Free'}</Badge>
        </div>
      )}
      <dl className='space-y-3 text-[13px]'>
        {billing.ai_available && <Usage label='AI actions this month' used={usage.ai} limit={limits.aiPerMonth} />}
        <Usage label='Public resume links' used={usage.shared_resumes} limit={limits.sharedResumes} />
      </dl>

      {badgeHidden !== null && (
        <div className='mt-4'>
          <Toggle
            label='Remove “Made with Monolenz”'
            hint={limits.hideBadge ? 'From your public page and shared resumes.' : 'Part of Pro.'}
            checked={badgeHidden && limits.hideBadge}
            disabled={!limits.hideBadge}
            onChange={changeBadge}
          />
        </div>
      )}

      {billing.enabled && billing.subscription && (
        <Button
          variant='outline'
          className='mt-5'
          disabled={busy}
          onClick={() => leaveFor(api.portalUrl, 'Could not open billing')}
        >
          Manage subscription and invoices
        </Button>
      )}

      {billing.enabled && !isPro && (
        <div className='mt-5 rounded-lg border bg-secondary/50 p-4'>
          <h3 className='text-sm font-semibold'>Pro</h3>
          <ul className='mt-3 space-y-2 text-[13px]'>
            {planFeatures('pro', billing.ai_available).map((feature) => (
              <li key={feature} className='flex gap-2'>
                <Check className='mt-0.5 size-3.5 shrink-0 text-success' aria-hidden />
                {feature}
              </li>
            ))}
          </ul>
          <div className='mt-4 flex flex-wrap gap-2'>
            {billing.prices.map((price, index) => (
              <Button
                key={price.interval}
                variant={index === 0 ? 'default' : 'outline'}
                disabled={busy}
                onClick={() => subscribe(price.interval)}
              >
                {formatPrice(price)} per {price.interval}
              </Button>
            ))}
            {billing.prices.length === 0 && (
              <p className='text-[13px] text-muted-foreground'>Prices could not be loaded. Try again in a minute.</p>
            )}
          </div>
          <p className='mt-3 text-[12px] text-muted-foreground'>Renews automatically. Cancel any time, from here.</p>
        </div>
      )}
    </SettingsCard>
  );
}

function Usage({ label, used, limit }: { label: string; used: number; limit: number }) {
  return (
    <div>
      <div className='flex justify-between gap-3'>
        <dt className='text-muted-foreground'>{label}</dt>
        <dd className='tabular-nums'>
          {used} of {limit}
        </dd>
      </div>
      <div className='mt-1.5 h-1.5 overflow-hidden rounded-full bg-secondary' aria-hidden>
        <div
          className='h-full rounded-full bg-foreground'
          style={{ width: `${Math.min(100, (used / limit) * 100)}%` }}
        />
      </div>
    </div>
  );
}

import { toast } from 'sonner';
import { ApiError, describeApiError } from './common';

/** Show what went wrong; when the plan is the reason, offer the way to change it. */
export function toastApiError(err: unknown, fallback: string) {
  const { message } = describeApiError(err, fallback);
  if (err instanceof ApiError && err.status === 402) {
    toast.error(message, {
      action: { label: 'See plans', onClick: () => window.location.assign('/dashboard/settings#plan') },
    });
    return;
  }
  toast.error(message);
}

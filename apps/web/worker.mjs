/**
 * Worker entry: the OpenNext app plus the daily cron trigger from wrangler.jsonc.
 * The job runs through the app's own API route, so it gets the same database setup as a request.
 */
import app from './.open-next/worker.js';

export * from './.open-next/worker.js';

export default {
  fetch: app.fetch,

  async scheduled(_event, env, ctx) {
    if (!env.CRON_SECRET) {
      console.warn('CRON_SECRET is not set: reminders were not sent and old visits not deleted');
      return;
    }
    const request = new Request(`${env.NEXT_PUBLIC_SITE_URL}/api/v1/internal/daily`, {
      method: 'POST',
      headers: { authorization: `Bearer ${env.CRON_SECRET}` },
    });
    const response = await app.fetch(request, env, ctx);
    const body = await response.text();
    if (!response.ok) throw new Error(`Daily job failed with ${response.status}: ${body.slice(0, 300)}`);
    console.log('Daily job', body);
  },
};

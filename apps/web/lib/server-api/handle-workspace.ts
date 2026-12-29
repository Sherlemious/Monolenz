import crypto from 'node:crypto';
import { HTTP_STATUS_CODES } from '@monolenz/types/api';
import {
  billingSyncSchema,
  checkoutSchema,
  coverLetterCreateSchema,
  coverLetterGenerateSchema,
  coverLetterIdSchema,
  coverLetterUpdateSchema,
  importJsonSchema,
  importTextSchema,
  shareSlugSchema,
  visitSchema,
} from '@monolenz/types/validation/workspace-schemas';
import {
  authService,
  billingService,
  consumeRateLimit,
  importJsonResume,
  importResumeText,
  insightsService,
  sendFollowUpReminders,
} from 'api/core';
import { getRequestUser, serviceContext } from './auth';
import { getClientIp } from './client-ip';
import { jsonError, jsonSuccess, pdfResponse } from './http';
import { readJson, readText, requireAuth, siteUrl } from './request';
import { getCoverLetterService, getResumeService } from './services';

const notFound = () => jsonError('Not found', HTTP_STATUS_CODES.NOT_FOUND);

export async function handleBilling(request: Request, method: string, segments: string[]) {
  const route = `${method} ${segments.join('/')}`;
  if (route === 'GET offer') return jsonSuccess(await billingService.getOffer(), 'Offer retrieved');
  if (route === 'POST webhook') {
    await billingService.handleWebhook(await readText(request), request.headers.get('stripe-signature'));
    return jsonSuccess(null, 'Received');
  }

  const user = await requireAuth(request);
  if (route === 'GET ') return jsonSuccess(await billingService.getOverview(user.id), 'Billing retrieved');

  await consumeRateLimit('billingPerUser', user.id);
  if (route === 'POST checkout') {
    const { interval } = checkoutSchema.parse(await readJson(request));
    return jsonSuccess({ url: await billingService.createCheckout(user.id, interval, siteUrl(request)) });
  }
  if (route === 'POST portal') {
    return jsonSuccess({ url: await billingService.createPortal(user.id, siteUrl(request)) });
  }
  if (route === 'POST sync') {
    const { session_id } = billingSyncSchema.parse(await readJson(request));
    await billingService.syncCheckout(user.id, session_id);
    return jsonSuccess(await billingService.getOverview(user.id), 'Billing updated');
  }
  return notFound();
}

export async function handleCoverLetters(request: Request, method: string, segments: string[]) {
  const user = await requireAuth(request);
  const letters = getCoverLetterService();

  if (segments.length === 0) {
    if (method === 'GET') return jsonSuccess(await letters.listMine(user.id), 'Cover letters retrieved');
    if (method === 'POST') {
      const body = coverLetterCreateSchema.parse(await readJson(request));
      return jsonSuccess(await letters.createMine(user.id, body), 'Cover letter created', HTTP_STATUS_CODES.CREATED);
    }
    return notFound();
  }

  if (method === 'POST' && segments.length === 1 && segments[0] === 'generate') {
    await consumeRateLimit('tailorPerUser', user.id);
    await authService.requireVerifiedEmail(user.id);
    const body = coverLetterGenerateSchema.parse(await readJson(request));
    const letter = await letters.generate({ ...serviceContext(user, request), userId: user.id }, body);
    return jsonSuccess(letter, 'Cover letter created', HTTP_STATUS_CODES.CREATED);
  }

  const id = coverLetterIdSchema.parse(segments[0]);
  if (method === 'GET' && segments.length === 2 && segments[1] === 'pdf') {
    const { buffer, filename } = await letters.renderPdf(user.id, id);
    return pdfResponse(buffer, filename);
  }
  if (segments.length !== 1) return notFound();
  if (method === 'GET') return jsonSuccess(await letters.getMine(user.id, id), 'Cover letter retrieved');
  if (method === 'PUT') {
    const body = coverLetterUpdateSchema.parse(await readJson(request));
    return jsonSuccess(await letters.updateMine(user.id, id, body), 'Cover letter saved');
  }
  if (method === 'DELETE') {
    await letters.deleteMine(user.id, id);
    return jsonSuccess(null, 'Cover letter deleted');
  }
  return notFound();
}

export async function handleImport(request: Request, method: string, segments: string[]) {
  const user = await requireAuth(request);
  if (method === 'POST' && segments.length === 1 && segments[0] === 'json-resume') {
    const { resume } = importJsonSchema.parse(await readJson(request));
    return jsonSuccess(importJsonResume(resume), 'Resume read');
  }
  if (method === 'POST' && segments.length === 1 && segments[0] === 'text') {
    await consumeRateLimit('tailorPerUser', user.id);
    await authService.requireVerifiedEmail(user.id);
    const { text } = importTextSchema.parse(await readJson(request));
    return jsonSuccess(await importResumeText(user.id, text), 'Resume read');
  }
  return notFound();
}

export async function handleInsights(request: Request, method: string, segments: string[]) {
  const user = await requireAuth(request);
  if (method !== 'GET' || segments.length > 0) return notFound();
  return jsonSuccess(await insightsService.getInsights(user.id), 'Insights retrieved');
}

export async function handleShared(request: Request, method: string, segments: string[]) {
  if (method !== 'GET' || segments.length < 1 || segments.length > 2) return notFound();
  const slug = shareSlugSchema.safeParse(segments[0]);
  if (!slug.success) return jsonError('Resume not found', HTTP_STATUS_CODES.NOT_FOUND);

  if (segments.length === 1) {
    return jsonSuccess(await getResumeService().getShared(slug.data), 'Resume retrieved');
  }
  if (segments[1] !== 'pdf') return notFound();
  await consumeRateLimit('sharedPdfPerIp', await getClientIp(request));
  const { buffer, filename } = await getResumeService().renderSharedPdf(slug.data);
  const response = pdfResponse(buffer, filename, 'inline');
  response.headers.set('X-Robots-Tag', 'noindex');
  return response;
}

/** Sent by the public pages themselves. Counting must never get in a visitor's way, so it always answers 200. */
export async function handleVisits(request: Request, method: string, segments: string[]) {
  if (method !== 'POST' || segments.length > 0) return notFound();
  const visit = visitSchema.safeParse(await readJson(request));
  if (visit.success) {
    try {
      const ip = await getClientIp(request);
      await consumeRateLimit('visitPerIp', ip);
      const { referrer, ...target } = visit.data;
      await insightsService.recordVisit({
        target,
        referrer,
        ip,
        userAgent: request.headers.get('user-agent') ?? undefined,
        viewerId: (await getRequestUser(request))?.id,
        host: new URL(siteUrl(request)).hostname,
      });
    } catch (error) {
      console.warn('Visit not counted', error instanceof Error ? error.message : error);
    }
  }
  return jsonSuccess(null);
}

/** Called by the daily cron trigger (apps/web/worker.mjs), never by browsers. */
export async function handleInternal(request: Request, method: string, segments: string[]) {
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${secret}`);
  if (!secret || given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return notFound();

  if (method === 'POST' && segments.length === 1 && segments[0] === 'daily') {
    const reminders = await sendFollowUpReminders(siteUrl(request));
    const deleted_visits = await insightsService.deleteOldVisits();
    return jsonSuccess({ reminders, deleted_visits }, 'Daily jobs done');
  }
  return notFound();
}

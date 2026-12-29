import { HTTP_STATUS_CODES } from '@monolenz/types/api';
import { ServiceError, type AuthUser } from 'api/core';
import { getRequestUser } from './auth';

export class UnauthorizedError extends Error {
  statusCode = HTTP_STATUS_CODES.UNAUTHORIZED;
  constructor() {
    super('Authentication required');
    this.name = 'UnauthorizedError';
  }
}

export function requiredSegment(segments: string[], index: number) {
  const value = segments[index];
  if (!value) {
    throw new Error('Missing path segment');
  }
  return value;
}

/** Far above any real profile, and small enough that parsing and validating it is cheap. */
const MAX_BODY_BYTES = 1024 * 1024;

/** The body as sent, e.g. for signature checks. */
export async function readText(request: Request): Promise<string> {
  const tooLarge = () => new ServiceError('Request body is too large', null, 413);
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) throw tooLarge();

  // content-length can be missing or wrong, so count what actually arrives.
  const reader = request.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let received = 0;
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    if (received > MAX_BODY_BYTES) {
      await reader.cancel();
      throw tooLarge();
    }
    text += decoder.decode(value, { stream: true });
  }

  return text + decoder.decode();
}

export async function readJson(request: Request) {
  const text = await readText(request);
  try {
    return JSON.parse(text) ?? {};
  } catch {
    return {};
  }
}

export function siteUrl(request: Request) {
  return (
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.PUBLIC_SITE_URL ||
    request.headers.get('origin') ||
    'http://localhost:3000'
  );
}

export async function requireAuth(request: Request): Promise<AuthUser> {
  const user = await getRequestUser(request);
  if (!user) throw new UnauthorizedError();
  return user;
}

import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../../config/prisma';
import type { AccountInfo } from '@monolenz/types/entities';
import { signAuthToken, verifyAuthToken, type AuthUser } from '../../config/auth';
import { isMailerConfigured, sendEmail } from '../infrastructure/mailer';
import { Logger } from '../../utils/logger';
import { cancelSubscriptionNow, updateCustomerEmail } from './billing.service';

const logger = new Logger('AuthService');
const HOUR = 60 * 60 * 1000;
const TOKEN_TTL_MS = { email_verify: 7 * 24 * HOUR, password_reset: HOUR, email_change: HOUR } as const;
type TokenType = keyof typeof TOKEN_TTL_MS;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class AuthError extends Error {
  constructor(
    message: string,
    public readonly status = 400
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

function toAuthUser(user: { id: string; email: string; role: string }): AuthUser {
  return { id: user.id, email: user.email, role: user.role };
}

function hashToken(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function issueToken(userId: string, type: TokenType, newEmail?: string) {
  const token = crypto.randomBytes(32).toString('hex');
  await prisma.auth_tokens.deleteMany({ where: { user_id: userId, type } });
  await prisma.auth_tokens.create({
    data: {
      user_id: userId,
      type,
      token_hash: hashToken(token),
      new_email: newEmail,
      expires_at: new Date(Date.now() + TOKEN_TTL_MS[type]),
    },
  });
  return token;
}

/** Single use: whoever deletes the row gets it, so two requests cannot both spend one token. */
async function spendToken(rawToken: string, type: TokenType, invalidMessage: string) {
  const record = await prisma.auth_tokens.findUnique({ where: { token_hash: hashToken(rawToken) } });
  if (!record || record.type !== type || record.expires_at < new Date()) throw new AuthError(invalidMessage, 400);
  const { count } = await prisma.auth_tokens.deleteMany({ where: { id: record.id } });
  if (count === 0) throw new AuthError(invalidMessage, 400);
  return record;
}

const link = (siteUrl: string, path: string, token: string) =>
  `${siteUrl.replace(/\/$/, '')}${path}?token=${encodeURIComponent(token)}`;

/** Who a session token belongs to, or null once it expired, was signed out or the account is gone. */
export async function authenticate(token: string): Promise<AuthUser | null> {
  const claims = await verifyAuthToken(token);
  if (!claims) return null;
  const user = await prisma.users.findUnique({
    where: { id: claims.id },
    select: { id: true, email: true, role: true, session_version: true },
  });
  if (!user || user.session_version !== claims.sessionVersion) return null;
  return toAuthUser(user);
}

export async function getAccount(userId: string): Promise<AccountInfo> {
  const user = await prisma.users.findUnique({ where: { id: userId } });
  if (!user) throw new AuthError('Account not found', 404);
  return {
    id: user.id,
    email: user.email,
    email_verified: user.email_verified_at !== null,
    email_reminders: user.email_reminders,
    email_available: isMailerConfigured(),
  };
}

export async function updatePreferences(userId: string, preferences: { email_reminders: boolean }) {
  await prisma.users.update({ where: { id: userId }, data: preferences });
  return getAccount(userId);
}

async function sendVerification(user: { id: string; email: string }, siteUrl: string) {
  const token = await issueToken(user.id, 'email_verify');
  return sendEmail(user.email, {
    subject: 'Confirm your email address',
    paragraphs: ['Welcome to Monolenz. Confirm this address so we can reach you if you ever lose your password.'],
    action: { label: 'Confirm email', url: link(siteUrl, '/verify-email', token) },
    footer: 'The link works for 7 days. If you did not create this account, you can ignore this email.',
  });
}

export async function resendVerification(userId: string, siteUrl: string) {
  const user = await prisma.users.findUnique({ where: { id: userId } });
  if (!user) throw new AuthError('Account not found', 404);
  if (user.email_verified_at) return;
  if (!isMailerConfigured() || !(await sendVerification(user, siteUrl))) {
    throw new AuthError('The email could not be sent. Please try again later.', 503);
  }
}

export async function verifyEmail(rawToken: string) {
  const record = await spendToken(rawToken, 'email_verify', 'This link is invalid or has expired.');
  await prisma.users.update({ where: { id: record.user_id }, data: { email_verified_at: new Date() } });
}

/**
 * AI costs money per call, so throwaway addresses must not get a free allowance each.
 * Only asked for when this deployment can actually send the confirmation.
 */
export async function requireVerifiedEmail(userId: string) {
  if (!isMailerConfigured()) return;
  const { email_verified } = await getAccount(userId);
  if (!email_verified) throw new AuthError('Confirm your email address first. The link is in your inbox.', 403);
}

/** The address changes only once the link sent to the new one is opened. */
export async function requestEmailChange(userId: string, password: string, newEmail: string, siteUrl: string) {
  if (!isMailerConfigured()) throw new AuthError('Changing your email is temporarily unavailable.', 503);
  const user = await prisma.users.findUnique({ where: { id: userId } });
  if (!user) throw new AuthError('Account not found', 404);
  if (!(await bcrypt.compare(password, user.password_hash))) throw new AuthError('Password is incorrect', 400);
  if (newEmail === user.email) throw new AuthError('That is already your email address', 400);
  if (await prisma.users.findUnique({ where: { email: newEmail } })) {
    throw new AuthError('An account with this email already exists', 409);
  }

  const token = await issueToken(userId, 'email_change', newEmail);
  const sent = await sendEmail(newEmail, {
    subject: 'Confirm your new email address',
    paragraphs: ['Use this link to make this the address you sign in to Monolenz with.'],
    action: { label: 'Use this address', url: link(siteUrl, '/confirm-email', token) },
    footer: 'The link works for 1 hour. If you did not ask for this, you can ignore this email.',
  });
  if (!sent) throw new AuthError('The email could not be sent. Please try again later.', 503);
}

export async function confirmEmailChange(rawToken: string) {
  const invalid = 'This link is invalid or has expired.';
  const record = await spendToken(rawToken, 'email_change', invalid);
  if (!record.new_email) throw new AuthError(invalid, 400);
  const before = await prisma.users.findUniqueOrThrow({ where: { id: record.user_id } });
  if (await prisma.users.findUnique({ where: { email: record.new_email } })) {
    throw new AuthError('An account with this email already exists', 409);
  }
  await prisma.$transaction([
    prisma.users.update({
      where: { id: record.user_id },
      data: { email: record.new_email, email_verified_at: new Date(), updated_at: new Date() },
    }),
    // Links already sent to the old address must stop working.
    prisma.auth_tokens.deleteMany({ where: { user_id: record.user_id } }),
  ]);
  await updateCustomerEmail(record.user_id, record.new_email);
  const support = process.env.NEXT_PUBLIC_SUPPORT_EMAIL;
  await sendEmail(before.email, {
    subject: 'Your Monolenz email address was changed',
    paragraphs: [
      `Your account now uses ${record.new_email}.`,
      `If this was not you, contact us right away${support ? ` at ${support}` : ''}.`,
    ],
  });
}

async function endSessions(userId: string, data: { password_hash?: string } = {}) {
  const user = await prisma.users.update({
    where: { id: userId },
    data: { ...data, session_version: { increment: 1 }, updated_at: new Date() },
  });
  return signAuthToken(toAuthUser(user), user.session_version);
}

/** Ends every session and returns a token for the one that asked. */
export async function signOutEverywhere(userId: string): Promise<{ token: string }> {
  return { token: await endSessions(userId) };
}

export async function register(email: string, password: string, siteUrl?: string) {
  const normalized = email.trim().toLowerCase();
  if (!EMAIL_PATTERN.test(normalized) || normalized.length > 255) throw new AuthError('Valid email is required');
  if (password.length < 8) throw new AuthError('Password must be at least 8 characters');

  const existing = await prisma.users.findUnique({ where: { email: normalized } });
  if (existing) throw new AuthError('An account with this email already exists', 409);

  const user = await prisma.users.create({
    data: {
      email: normalized,
      password_hash: await bcrypt.hash(password, 12),
      role: 'user',
    },
  });
  if (siteUrl && isMailerConfigured()) await sendVerification(user, siteUrl);

  const token = await signAuthToken(toAuthUser(user), user.session_version);
  return { token, user: toAuthUser(user) };
}

export async function login(email: string, password: string) {
  const normalized = email.trim().toLowerCase();
  const user = await prisma.users.findUnique({ where: { email: normalized } });
  if (!user) throw new AuthError('Invalid email or password', 401);

  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) throw new AuthError('Invalid email or password', 401);

  const token = await signAuthToken(toAuthUser(user), user.session_version);
  return { token, user: toAuthUser(user) };
}

/**
 * A reset link is a credential: it may only ever travel by email. Local
 * development has no mailer, so there (and only there) it is returned directly.
 */
function mayExposeResetUrl(): boolean {
  return process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test';
}

export async function requestPasswordReset(email: string, siteUrl: string): Promise<{ sent: true; resetUrl?: string }> {
  // Checked before the lookup so the answer never depends on whether the account exists.
  if (!isMailerConfigured() && !mayExposeResetUrl()) {
    logger.error('Password reset requested but RESEND_API_KEY is not configured');
    throw new AuthError('Password reset by email is temporarily unavailable. Please try again later.', 503);
  }

  const normalized = email.trim().toLowerCase();
  const user = await prisma.users.findUnique({ where: { email: normalized } });
  if (!user) return { sent: true };

  const raw = await issueToken(user.id, 'password_reset');
  const resetUrl = link(siteUrl, '/reset-password', raw);
  const sent = await sendEmail(user.email, {
    subject: 'Reset your Monolenz password',
    paragraphs: ['Someone asked to reset the password for this account. Use the button to choose a new one.'],
    action: { label: 'Choose a new password', url: resetUrl },
    footer: 'The link works for 1 hour. If you did not ask for this, you can ignore this email.',
  });
  if (!sent) {
    logger.warn('Password reset email was not sent', { userId: user.id });
  }
  return !sent && mayExposeResetUrl() ? { sent: true, resetUrl } : { sent: true };
}

/** Signs out every other device; the returned token keeps this one signed in. */
export async function changePassword(userId: string, currentPassword: string, newPassword: string) {
  if (newPassword.length < 8) throw new AuthError('Password must be at least 8 characters');
  if (currentPassword === newPassword) throw new AuthError('Choose a password you have not used before');

  const user = await prisma.users.findUnique({ where: { id: userId } });
  if (!user) throw new AuthError('Account not found', 404);

  const ok = await bcrypt.compare(currentPassword, user.password_hash);
  if (!ok) throw new AuthError('Current password is incorrect', 400);

  const token = await endSessions(userId, { password_hash: await bcrypt.hash(newPassword, 12) });
  await prisma.auth_tokens.deleteMany({ where: { user_id: userId } });
  return { token };
}

export async function deleteAccount(userId: string, password: string) {
  const user = await prisma.users.findUnique({ where: { id: userId } });
  if (!user) throw new AuthError('Account not found', 404);

  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) throw new AuthError('Password is incorrect', 400);

  await cancelSubscriptionNow(userId);
  await prisma.users.delete({ where: { id: userId } });
}

export async function resetPassword(rawToken: string, password: string) {
  if (password.length < 8) throw new AuthError('Password must be at least 8 characters');
  const record = await spendToken(rawToken, 'password_reset', 'Invalid or expired reset link');
  await endSessions(record.user_id, { password_hash: await bcrypt.hash(password, 12) });
  await prisma.auth_tokens.deleteMany({ where: { user_id: record.user_id } });
  // Opening the link proved that the address is theirs.
  await prisma.users.updateMany({
    where: { id: record.user_id, email_verified_at: null },
    data: { email_verified_at: new Date() },
  });
}

import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../../config/prisma';
import { signAuthToken, type AuthUser } from '../../config/auth';
import { isMailerConfigured, sendAuthEmail } from '../infrastructure/mailer';
import { Logger } from '../../utils/logger';

const logger = new Logger('AuthService');
const TOKEN_TTL_MS = 60 * 60 * 1000;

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

async function issueToken(userId: string, type: 'email_verify' | 'password_reset') {
  const token = crypto.randomBytes(32).toString('hex');
  await prisma.auth_tokens.deleteMany({ where: { user_id: userId, type } });
  await prisma.auth_tokens.create({
    data: {
      user_id: userId,
      type,
      token_hash: hashToken(token),
      expires_at: new Date(Date.now() + TOKEN_TTL_MS),
    },
  });
  return token;
}

export async function register(email: string, password: string) {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !normalized.includes('@')) throw new AuthError('Valid email is required');
  if (password.length < 8) throw new AuthError('Password must be at least 8 characters');

  const existing = await prisma.users.findUnique({ where: { email: normalized } });
  if (existing) throw new AuthError('An account with this email already exists', 409);

  const user = await prisma.users.create({
    data: {
      email: normalized,
      password_hash: await bcrypt.hash(password, 12),
      email_verified_at: new Date(),
      role: 'user',
    },
  });

  const token = await signAuthToken(toAuthUser(user));
  return { token, user: toAuthUser(user) };
}

export async function login(email: string, password: string) {
  const normalized = email.trim().toLowerCase();
  const user = await prisma.users.findUnique({ where: { email: normalized } });
  if (!user) throw new AuthError('Invalid email or password', 401);

  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) throw new AuthError('Invalid email or password', 401);

  const token = await signAuthToken(toAuthUser(user));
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
  const resetUrl = `${siteUrl.replace(/\/$/, '')}/reset-password?token=${raw}`;
  const sent = await sendAuthEmail(
    user.email,
    'Reset your Monolenz password',
    `Reset your password: ${resetUrl}\nThis link expires in 1 hour.`
  );
  if (!sent) {
    logger.warn('Password reset email was not sent', { userId: user.id });
  }
  return !sent && mayExposeResetUrl() ? { sent: true, resetUrl } : { sent: true };
}

export async function changePassword(userId: string, currentPassword: string, newPassword: string) {
  if (newPassword.length < 8) throw new AuthError('Password must be at least 8 characters');
  if (currentPassword === newPassword) throw new AuthError('Choose a password you have not used before');

  const user = await prisma.users.findUnique({ where: { id: userId } });
  if (!user) throw new AuthError('Account not found', 404);

  const ok = await bcrypt.compare(currentPassword, user.password_hash);
  if (!ok) throw new AuthError('Current password is incorrect', 400);

  await prisma.$transaction([
    prisma.users.update({
      where: { id: userId },
      data: { password_hash: await bcrypt.hash(newPassword, 12), updated_at: new Date() },
    }),
    prisma.auth_tokens.deleteMany({ where: { user_id: userId } }),
  ]);
}

export async function deleteAccount(userId: string, password: string) {
  const user = await prisma.users.findUnique({ where: { id: userId } });
  if (!user) throw new AuthError('Account not found', 404);

  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) throw new AuthError('Password is incorrect', 400);

  await prisma.users.delete({ where: { id: userId } });
}

export async function resetPassword(rawToken: string, password: string) {
  if (password.length < 8) throw new AuthError('Password must be at least 8 characters');
  const tokenHash = hashToken(rawToken);
  const record = await prisma.auth_tokens.findUnique({ where: { token_hash: tokenHash } });
  if (!record || record.type !== 'password_reset' || record.expires_at < new Date()) {
    throw new AuthError('Invalid or expired reset link', 400);
  }

  await prisma.$transaction([
    prisma.users.update({
      where: { id: record.user_id },
      data: { password_hash: await bcrypt.hash(password, 12), updated_at: new Date() },
    }),
    prisma.auth_tokens.deleteMany({ where: { user_id: record.user_id, type: 'password_reset' } }),
  ]);
}

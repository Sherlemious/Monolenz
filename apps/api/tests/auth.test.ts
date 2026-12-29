import { afterEach, describe, expect, it, vi } from 'vitest';
import { authService, prisma, verifyAuthToken } from '../src/core';
import { PASSWORD, createUser, unique } from './fixtures';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function tokenFrom(url: string | undefined) {
  return new URL(url ?? '').searchParams.get('token') ?? '';
}

describe('sign up and sign in', () => {
  it('creates an account, normalises the email and returns a valid session token', async () => {
    const name = unique('Mixed');
    const { token, user } = await authService.register(`  ${name}@Example.COM `, PASSWORD);
    expect(user.email).toBe(`${name}@example.com`.toLowerCase());
    expect(await verifyAuthToken(token)).toMatchObject({ id: user.id, role: 'user' });
    await expect(authService.login(user.email.toUpperCase(), PASSWORD)).resolves.toMatchObject({ user });
  });

  it('stores a hash, never the password', async () => {
    const user = await createUser();
    const row = await prisma.users.findUniqueOrThrow({ where: { id: user.id } });
    expect(row.password_hash).not.toContain(PASSWORD);
  });

  it('rejects duplicates, bad emails, short passwords and wrong credentials', async () => {
    const user = await createUser();
    await expect(authService.register(user.email, PASSWORD)).rejects.toMatchObject({ status: 409 });
    await expect(authService.register('nope', PASSWORD)).rejects.toMatchObject({ status: 400 });
    await expect(authService.register(`${unique('x')}@example.com`, 'short')).rejects.toMatchObject({ status: 400 });
    await expect(authService.login(user.email, 'wrong')).rejects.toMatchObject({ status: 401 });
    await expect(authService.login('ghost@example.com', PASSWORD)).rejects.toMatchObject({ status: 401 });
  });

  it('rejects a tampered session token', async () => {
    const { token } = await createUser();
    expect(await verifyAuthToken(`${token.slice(0, -3)}abc`)).toBeNull();
  });
});

describe('password reset', () => {
  // Regression: production used to hand the reset link to whoever asked for it.
  it.each(['production', 'staging', ''])('never exposes the link when NODE_ENV is "%s"', async (env) => {
    const user = await createUser();
    vi.stubEnv('NODE_ENV', env);
    await expect(authService.requestPasswordReset(user.email, 'https://x.test')).rejects.toMatchObject({ status: 503 });
    expect(await prisma.auth_tokens.count({ where: { user_id: user.id } })).toBe(0);
  });

  it('answers the same for unknown accounts when email is not configured', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    await expect(authService.requestPasswordReset('ghost@example.com', 'https://x.test')).rejects.toMatchObject({
      status: 503,
    });
  });

  it.each([true, false])('emails the link in production without returning it (delivered: %s)', async (ok) => {
    const user = await createUser();
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('RESEND_API_KEY', 'test-key');
    const fetchMock = vi.fn(async () => new Response('{}', { status: ok ? 200 : 500 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(authService.requestPasswordReset(user.email, 'https://x.test')).resolves.toEqual({ sent: true });
    await expect(authService.requestPasswordReset('ghost@example.com', 'https://x.test')).resolves.toEqual({
      sent: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(fetchMock.mock.calls[0])).toContain('https://x.test/reset-password?token=');
  });

  it('changes the password once, then the link is dead', async () => {
    const user = await createUser();
    const { resetUrl } = await authService.requestPasswordReset(user.email, 'https://x.test');
    const token = tokenFrom(resetUrl);

    await authService.resetPassword(token, 'N3w-password!');
    await expect(authService.login(user.email, 'N3w-password!')).resolves.toBeTruthy();
    await expect(authService.login(user.email, PASSWORD)).rejects.toMatchObject({ status: 401 });
    await expect(authService.resetPassword(token, 'An0ther-one!')).rejects.toMatchObject({ status: 400 });
  });

  it('rejects expired links and replaces older ones', async () => {
    const user = await createUser();
    const first = tokenFrom((await authService.requestPasswordReset(user.email, 'https://x.test')).resetUrl);
    const second = tokenFrom((await authService.requestPasswordReset(user.email, 'https://x.test')).resetUrl);
    await expect(authService.resetPassword(first, 'N3w-password!')).rejects.toMatchObject({ status: 400 });

    await prisma.auth_tokens.updateMany({ where: { user_id: user.id }, data: { expires_at: new Date(0) } });
    await expect(authService.resetPassword(second, 'N3w-password!')).rejects.toMatchObject({ status: 400 });
  });
});

describe('account management', () => {
  it('requires the current password to change it', async () => {
    const user = await createUser();
    await expect(authService.changePassword(user.id, 'wrong', 'N3w-password!')).rejects.toMatchObject({ status: 400 });
    await expect(authService.changePassword(user.id, PASSWORD, PASSWORD)).rejects.toMatchObject({ status: 400 });
    await authService.changePassword(user.id, PASSWORD, 'N3w-password!');
    await expect(authService.login(user.email, 'N3w-password!')).resolves.toBeTruthy();
  });

  it('deletes the account only with the right password', async () => {
    const user = await createUser();
    await expect(authService.deleteAccount(user.id, 'wrong')).rejects.toMatchObject({ status: 400 });
    await authService.deleteAccount(user.id, PASSWORD);
    expect(await prisma.users.findUnique({ where: { id: user.id } })).toBeNull();
  });
});

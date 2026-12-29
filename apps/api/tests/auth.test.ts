import { afterEach, describe, expect, it, vi } from 'vitest';
import { SignJWT } from 'jose';
import { renderEmail } from '../src/services/infrastructure/mailer';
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

describe('sessions', () => {
  it('ends old sessions when the password changes, and keeps the one that changed it', async () => {
    const user = await createUser();
    expect(await authService.authenticate(user.token)).toMatchObject({ id: user.id });
    const { token } = await authService.changePassword(user.id, PASSWORD, 'N3w-password!');
    expect(await authService.authenticate(user.token)).toBeNull();
    expect(await authService.authenticate(token)).toMatchObject({ id: user.id });
  });

  it('ends every session after a password reset, on request, and when the account is deleted', async () => {
    const user = await createUser();
    const { resetUrl } = await authService.requestPasswordReset(user.email, 'https://x.test');
    await authService.resetPassword(tokenFrom(resetUrl), 'N3w-password!');
    expect(await authService.authenticate(user.token)).toBeNull();

    const { token } = await authService.login(user.email, 'N3w-password!');
    const next = await authService.signOutEverywhere(user.id);
    expect(await authService.authenticate(token)).toBeNull();
    expect(await authService.authenticate(next.token)).toMatchObject({ email: user.email });

    await authService.deleteAccount(user.id, 'N3w-password!');
    expect(await authService.authenticate(next.token)).toBeNull();
  });

  it('accepts tokens from before session versions existed until the next password change', async () => {
    const user = await createUser();
    const legacy = await new SignJWT({ email: user.email, role: 'user' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(user.id)
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(process.env.AUTH_SECRET));
    expect(await authService.authenticate(legacy)).toMatchObject({ id: user.id });
    await authService.signOutEverywhere(user.id);
    expect(await authService.authenticate(legacy)).toBeNull();
  });
});

describe('email address', () => {
  function fakeMail(status = 200) {
    vi.stubEnv('RESEND_API_KEY', 'test-key');
    const mock = vi.fn(async (_url: string, init: RequestInit) => {
      void init;
      return new Response('{}', { status });
    });
    vi.stubGlobal('fetch', mock);
    const messages = () =>
      mock.mock.calls.map(([, init]) => JSON.parse(String(init.body)) as { to: string[]; text: string; html: string });
    const link = () => tokenFrom(/https:\S+/.exec(messages().at(-1)!.text)?.[0]);
    return { mock, messages, link };
  }

  it('sends a confirmation on sign-up that works once', async () => {
    const mail = fakeMail();
    const email = `${unique('new')}@example.com`;
    const { user } = await authService.register(email, PASSWORD, 'https://x.test');
    expect(mail.messages()[0]!.to).toEqual([email]);
    expect(await authService.getAccount(user.id)).toMatchObject({ email_verified: false, email_available: true });
    await expect(authService.requireVerifiedEmail(user.id)).rejects.toMatchObject({ status: 403 });

    const token = mail.link();
    await authService.verifyEmail(token);
    await expect(authService.requireVerifiedEmail(user.id)).resolves.toBeUndefined();
    await expect(authService.verifyEmail(token)).rejects.toMatchObject({ status: 400 });
  });

  it('still creates the account when the confirmation cannot be sent', async () => {
    fakeMail(500);
    const { user } = await authService.register(`${unique('new')}@example.com`, PASSWORD, 'https://x.test');
    await expect(authService.resendVerification(user.id, 'https://x.test')).rejects.toMatchObject({ status: 503 });
  });

  it('changes only after the new address confirms, and tells the old one', async () => {
    const mail = fakeMail();
    const user = await createUser();
    const next = `${unique('next')}@example.com`;
    await expect(authService.requestEmailChange(user.id, 'wrong', next, 'https://x.test')).rejects.toMatchObject({
      status: 400,
    });
    await authService.requestEmailChange(user.id, PASSWORD, next, 'https://x.test');
    expect(mail.messages().at(-1)!.to).toEqual([next]);
    expect((await authService.getAccount(user.id)).email).toBe(user.email);

    await authService.confirmEmailChange(mail.link());
    expect(mail.messages().at(-1)!.to).toEqual([user.email]);
    await expect(authService.login(next, PASSWORD)).resolves.toBeTruthy();
    await expect(authService.login(user.email, PASSWORD)).rejects.toMatchObject({ status: 401 });
  });

  it('refuses an address that is taken, also when it was taken after asking', async () => {
    const mail = fakeMail();
    const [ann, bob] = [await createUser(), await createUser()];
    await expect(authService.requestEmailChange(ann.id, PASSWORD, bob.email, 'https://x.test')).rejects.toMatchObject({
      status: 409,
    });
    const wanted = `${unique('late')}@example.com`;
    await authService.requestEmailChange(ann.id, PASSWORD, wanted, 'https://x.test');
    const token = mail.link();
    await authService.register(wanted, PASSWORD);
    await expect(authService.confirmEmailChange(token)).rejects.toMatchObject({ status: 409 });
  });

  it('does not accept one kind of link for another', async () => {
    const mail = fakeMail();
    const { user } = await authService.register(`${unique('mix')}@example.com`, PASSWORD, 'https://x.test');
    const token = mail.link();
    await expect(authService.resetPassword(token, 'N3w-password!')).rejects.toMatchObject({ status: 400 });
    await expect(authService.confirmEmailChange(token)).rejects.toMatchObject({ status: 400 });
    expect((await authService.getAccount(user.id)).email_verified).toBe(false);
  });

  it('escapes what goes into the HTML part', () => {
    const { html, text } = renderEmail({ subject: 'Hi', paragraphs: ['<img src=x> & "Acme"'] });
    expect(html).not.toContain('<img');
    expect(text).toContain('<img src=x>');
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

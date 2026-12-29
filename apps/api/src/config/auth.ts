import { SignJWT, jwtVerify, type JWTPayload } from 'jose';

export const SESSION_COOKIE = 'ml_session';
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export type AuthUser = {
  id: string;
  email: string;
  role: string;
};

function getSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('AUTH_SECRET must be set to a string of at least 32 characters');
  }
  return new TextEncoder().encode(secret);
}

export type VerifiedToken = AuthUser & { sessionVersion: number };

export async function signAuthToken(user: AuthUser, sessionVersion = 0): Promise<string> {
  return new SignJWT({ email: user.email, role: user.role, sv: sessionVersion })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getSecret());
}

/** Checks the signature only. `authService.authenticate` also checks that the session was not ended. */
export async function verifyAuthToken(token: string): Promise<VerifiedToken | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    const user = payloadToUser(payload);
    // Tokens issued before session versions existed count as version 0.
    return user && { ...user, sessionVersion: typeof payload.sv === 'number' ? payload.sv : 0 };
  } catch {
    return null;
  }
}

export function payloadToUser(payload: JWTPayload): AuthUser | null {
  const id = typeof payload.sub === 'string' ? payload.sub : null;
  const email = typeof payload.email === 'string' ? payload.email : null;
  const role = typeof payload.role === 'string' ? payload.role : 'user';
  if (!id || !email) return null;
  return { id, email, role };
}

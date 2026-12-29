import { cookies } from 'next/headers';
import { authService, type AuthUser, type ServiceContext } from 'api/core';
import { SESSION_COOKIE } from '@/lib/auth/constants';

export async function getRequestUser(request: Request): Promise<AuthUser | null> {
  const header = request.headers.get('authorization');
  const bearer = header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (bearer) {
    return authService.authenticate(bearer);
  }

  const jar = await cookies();
  const cookieToken = jar.get(SESSION_COOKIE)?.value;
  if (!cookieToken) return null;
  return authService.authenticate(cookieToken);
}

export function serviceContext(user?: AuthUser | null, request?: Request): ServiceContext {
  return {
    userId: user?.id,
    userRole: user?.role,
    ipAddress: request?.headers.get('x-forwarded-for') ?? undefined,
    userAgent: request?.headers.get('user-agent') ?? undefined,
  };
}

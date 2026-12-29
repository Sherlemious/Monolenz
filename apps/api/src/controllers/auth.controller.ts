import { Request, Response } from 'express';
import { ZodError } from 'zod';
import { HTTP_STATUS_CODES } from '@monolenz/types';
import { authSchemas } from '@monolenz/types/validation';
import * as authService from '../services/domain/auth.service';
import { AuthError } from '../services/domain/auth.service';
import { Logger } from '../utils/logger';

const logger = new Logger('AuthController');

function siteUrl(req: Request) {
  return process.env.PUBLIC_SITE_URL || req.get('origin') || 'http://localhost:3000';
}

function handleAuthError(res: Response, error: unknown) {
  if (error instanceof AuthError) {
    return res.status(error.status).json({
      success: false,
      message: error.message,
      errors: [{ field: 'auth', message: error.message }],
    });
  }
  logger.error('Auth error', { error: error as Error });
  return res.status(HTTP_STATUS_CODES.INTERNAL_SERVER_ERROR).json({
    success: false,
    message: 'Authentication service error',
    errors: [{ field: 'auth', message: 'Internal authentication error' }],
  });
}

export async function register(req: Request, res: Response) {
  try {
    const { email, password } = req.body ?? {};
    const result = await authService.register(String(email || ''), String(password || ''));
    return res.status(HTTP_STATUS_CODES.CREATED).json({ success: true, data: result });
  } catch (error) {
    return handleAuthError(res, error);
  }
}

export async function login(req: Request, res: Response) {
  try {
    const { email, password } = req.body ?? {};
    const result = await authService.login(String(email || ''), String(password || ''));
    return res.status(HTTP_STATUS_CODES.OK).json({ success: true, data: result });
  } catch (error) {
    return handleAuthError(res, error);
  }
}

export async function me(req: Request, res: Response) {
  if (!req.user) {
    return res.status(HTTP_STATUS_CODES.UNAUTHORIZED).json({
      success: false,
      message: 'Authentication required',
    });
  }
  return res.status(HTTP_STATUS_CODES.OK).json({ success: true, data: { user: req.user } });
}

export async function forgotPassword(req: Request, res: Response) {
  try {
    const { email } = req.body ?? {};
    const result = await authService.requestPasswordReset(String(email || ''), siteUrl(req));
    return res.status(HTTP_STATUS_CODES.OK).json({
      success: true,
      message: 'If that email exists, a reset link was sent.',
      data: result,
    });
  } catch (error) {
    return handleAuthError(res, error);
  }
}

export async function changePassword(req: Request, res: Response) {
  try {
    if (!req.userId) {
      return res.status(HTTP_STATUS_CODES.UNAUTHORIZED).json({
        success: false,
        message: 'Authentication required',
      });
    }
    const body = authSchemas.changePassword.parse(req.body ?? {});
    const data = await authService.changePassword(req.userId, body.currentPassword, body.newPassword);
    return res.status(HTTP_STATUS_CODES.OK).json({ success: true, message: 'Password updated', data });
  } catch (error) {
    if (error instanceof ZodError) {
      const message = error.issues[0]?.message ?? 'Check the password and try again';
      return res.status(HTTP_STATUS_CODES.UNPROCESSABLE_ENTITY).json({
        success: false,
        message,
        errors: error.issues.map((issue) => ({ field: issue.path.join('.') || 'password', message: issue.message })),
      });
    }
    return handleAuthError(res, error);
  }
}

export async function deleteAccount(req: Request, res: Response) {
  try {
    if (!req.userId) {
      return res.status(HTTP_STATUS_CODES.UNAUTHORIZED).json({
        success: false,
        message: 'Authentication required',
      });
    }
    const body = authSchemas.deleteAccount.parse(req.body ?? {});
    await authService.deleteAccount(req.userId, body.password);
    return res.status(HTTP_STATUS_CODES.OK).json({ success: true, message: 'Account deleted' });
  } catch (error) {
    if (error instanceof ZodError) {
      const message = error.issues[0]?.message ?? 'Password is required';
      return res.status(HTTP_STATUS_CODES.UNPROCESSABLE_ENTITY).json({
        success: false,
        message,
      });
    }
    return handleAuthError(res, error);
  }
}

export async function resetPassword(req: Request, res: Response) {
  try {
    const { token, password } = req.body ?? {};
    await authService.resetPassword(String(token || ''), String(password || ''));
    return res.status(HTTP_STATUS_CODES.OK).json({ success: true, message: 'Password updated' });
  } catch (error) {
    return handleAuthError(res, error);
  }
}

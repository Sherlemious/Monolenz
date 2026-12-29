import { HTTP_STATUS_CODES } from '@monolenz/types/api';
import { authSchemas, profileSchemas, usernameSchema } from '@monolenz/types/validation';
import {
  batchVersionUpdateSchema,
  listBlocksQuerySchema,
  listVersionsQuerySchema,
} from '@monolenz/types/validation/block-schemas';
import {
  resumeCreateSchema,
  resumeIdParamsSchema,
  resumeTailorApplySchema,
  resumeTailorSchema,
  resumeUpdateSchema,
} from '@monolenz/types/validation/resume-schemas';
import {
  applicationCreateSchema,
  applicationIdParamsSchema,
  applicationUpdateSchema,
} from '@monolenz/types/validation/application-schemas';
import { z } from 'zod';
import { ServiceError, authService, clearRateLimit, consumeRateLimit, profileLinkService } from 'api/core';
import { jsonError, jsonFromError, jsonSuccess, pdfResponse } from './http';
import { getRequestUser, requireUser, serviceContext } from './auth';
import { getApplicationService, getProfileServices, getResumeService } from './services';
import { getClientIp } from './client-ip';

const linkInputSchema = z.string().trim().min(1, 'URL is required').max(500, 'URL is too long');
const syncLinksSchema = z.array(
  z.object({
    id: z.number().int().positive().optional(),
    platform_id: z.number().int().positive().nullable().optional(),
    url: linkInputSchema,
    label: z.string().max(100).nullable().optional(),
    is_public: z.boolean().optional(),
    sort_order: z.number().int().min(0).optional(),
  })
);

class UnauthorizedError extends Error {
  statusCode = HTTP_STATUS_CODES.UNAUTHORIZED;
  constructor() {
    super('Authentication required');
    this.name = 'UnauthorizedError';
  }
}

function requiredSegment(segments: string[], index: number) {
  const value = segments[index];
  if (!value) {
    throw new Error('Missing path segment');
  }
  return value;
}

/** Far above any real profile, and small enough that parsing and validating it is cheap. */
const MAX_BODY_BYTES = 1024 * 1024;

async function readJson(request: Request) {
  const tooLarge = () => new ServiceError('Request body is too large', null, 413);
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) throw tooLarge();

  // content-length can be missing or wrong, so count what actually arrives.
  const reader = request.body?.getReader();
  if (!reader) return {};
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

  try {
    return JSON.parse(text + decoder.decode()) ?? {};
  } catch {
    return {};
  }
}

function accountKey(email: unknown) {
  return String(email || '')
    .trim()
    .toLowerCase();
}

function siteUrl(request: Request) {
  return (
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.PUBLIC_SITE_URL ||
    request.headers.get('origin') ||
    'http://localhost:3000'
  );
}

async function requireAuth(request: Request) {
  try {
    return await requireUser(request);
  } catch {
    throw new UnauthorizedError();
  }
}

export async function handleV1Request(request: Request, path: string[]) {
  try {
    const segments = path.filter(Boolean);
    const method = request.method.toUpperCase();

    if (segments[0] === 'auth') {
      return await handleAuth(request, method, segments.slice(1));
    }
    if (segments[0] === 'profiles') {
      return await handleProfiles(request, method, segments.slice(1));
    }
    if (segments[0] === 'resumes') {
      return await handleResumes(request, method, segments.slice(1));
    }
    if (segments[0] === 'applications') {
      return await handleApplications(request, method, segments.slice(1));
    }

    return jsonError('Not found', HTTP_STATUS_CODES.NOT_FOUND);
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return jsonError(error.message, error.statusCode);
    }
    return jsonFromError(error);
  }
}

async function handleAuth(request: Request, method: string, segments: string[]) {
  const route = segments.join('/');

  if (method === 'POST' && route === 'register') {
    await consumeRateLimit('registerPerIp', await getClientIp(request));
    const body = (await readJson(request)) as { email?: string; password?: string };
    const result = await authService.register(String(body.email || ''), String(body.password || ''));
    return jsonSuccess(result, 'Account created', HTTP_STATUS_CODES.CREATED);
  }

  if (method === 'POST' && route === 'login') {
    const ip = await getClientIp(request);
    await consumeRateLimit('loginPerIp', ip);
    const body = (await readJson(request)) as { email?: string; password?: string };
    // Per IP *and* account, so nobody can lock someone else out of their account.
    const attempt = `${ip}:${accountKey(body.email)}`;
    await consumeRateLimit('loginPerAccount', attempt);
    const result = await authService.login(String(body.email || ''), String(body.password || ''));
    await clearRateLimit('loginPerAccount', attempt);
    return jsonSuccess(result, 'Logged in');
  }

  if (method === 'GET' && route === 'me') {
    const user = await requireAuth(request);
    return jsonSuccess({ user }, 'Authenticated');
  }

  if (method === 'POST' && route === 'forgot-password') {
    await consumeRateLimit('forgotPerIp', await getClientIp(request));
    const body = (await readJson(request)) as { email?: string };
    await consumeRateLimit('forgotPerAccount', accountKey(body.email));
    const result = await authService.requestPasswordReset(String(body.email || ''), siteUrl(request));
    return jsonSuccess(result, 'If that email exists, a reset link was sent.');
  }

  if (method === 'POST' && route === 'reset-password') {
    await consumeRateLimit('resetPerIp', await getClientIp(request));
    const body = (await readJson(request)) as { token?: string; password?: string };
    await authService.resetPassword(String(body.token || ''), String(body.password || ''));
    return jsonSuccess(null, 'Password updated');
  }

  if (method === 'POST' && route === 'change-password') {
    const user = await requireAuth(request);
    await consumeRateLimit('passwordPerUser', user.id);
    const body = authSchemas.changePassword.parse(await readJson(request));
    await authService.changePassword(user.id, body.currentPassword, body.newPassword);
    return jsonSuccess(null, 'Password updated');
  }

  if (method === 'POST' && route === 'delete-account') {
    const user = await requireAuth(request);
    await consumeRateLimit('passwordPerUser', user.id);
    const body = authSchemas.deleteAccount.parse(await readJson(request));
    await authService.deleteAccount(user.id, body.password);
    return jsonSuccess(null, 'Account deleted');
  }

  return jsonError('Not found', HTTP_STATUS_CODES.NOT_FOUND);
}

async function handleProfiles(request: Request, method: string, segments: string[]) {
  const { profileService, profileRepository, blockService } = getProfileServices();
  const url = new URL(request.url);

  if (method === 'GET' && segments.length === 1 && segments[0] === 'platforms') {
    const platforms = await profileLinkService.listActivePlatforms();
    return jsonSuccess(platforms, 'Platforms retrieved successfully');
  }

  if (method === 'GET' && segments.length === 2 && segments[0] === 'public') {
    const identifier = requiredSegment(segments, 1);
    const user = await getRequestUser(request);
    const profile = await profileService.getProfileByIdentifier(identifier, serviceContext(user, request), {
      includeLinks: true,
      publicOnly: true,
    });
    if (!profile) return jsonError('Profile not found', HTTP_STATUS_CODES.NOT_FOUND);
    return jsonSuccess(profile, 'Public profile retrieved successfully');
  }

  if (method === 'GET' && segments.length === 1 && segments[0] === 'search') {
    const user = await getRequestUser(request);
    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '10', 10) || 10));
    const result = await profileService.searchProfiles(
      {
        page,
        limit,
        sort: url.searchParams.get('sort') || '',
        order: url.searchParams.get('order') === 'desc' ? 'desc' : 'asc',
        query: url.searchParams.get('search') || url.searchParams.get('query') || undefined,
      },
      serviceContext(user, request)
    );
    return jsonSuccess(result.data, 'Profiles retrieved successfully');
  }

  if (method === 'GET' && segments.length === 3 && segments[0] === 'username' && segments[2] === 'availability') {
    const username = usernameSchema.parse(requiredSegment(segments, 1));
    const user = await getRequestUser(request);
    const available = await profileService.checkUsernameAvailability(username, user?.id);
    return jsonSuccess({ username, available }, available ? 'Username is available' : 'Username is not available');
  }

  if (method === 'GET' && segments.length === 3 && segments[2] === 'latest' && segments[1] === 'versions') {
    const identifier = requiredSegment(segments, 0);
    const user = await getRequestUser(request);
    const profileId = identifier === 'me' ? user?.id : (await profileRepository.findByIdentifier(identifier))?.id;
    if (!profileId) return jsonError('Profile not found', HTTP_STATUS_CODES.NOT_FOUND);
    const version = await blockService.getLatestVersion(profileId);
    if (!version) return jsonError('No versions found for this profile', HTTP_STATUS_CODES.NOT_FOUND);
    const isOwner = Boolean(user?.id && user.id === profileId);
    const blocks = await blockService.listBlocksForVersion(version.id, { publicOnly: !isOwner });
    return jsonSuccess({ version, blocks }, 'Latest version retrieved');
  }

  if (method === 'GET' && segments.length === 4 && segments[1] === 'versions' && segments[3] === 'blocks') {
    const identifier = requiredSegment(segments, 0);
    const versionId = z.coerce.number().int().positive().parse(segments[2]);
    const query = listBlocksQuerySchema.parse({
      section_name: url.searchParams.get('section_name') || url.searchParams.get('section') || undefined,
      block_type: url.searchParams.get('block_type') || undefined,
    });
    const user = await getRequestUser(request);
    const profileId = identifier === 'me' ? user?.id : (await profileRepository.findByIdentifier(identifier))?.id;
    if (!profileId) return jsonError('Profile not found', HTTP_STATUS_CODES.NOT_FOUND);
    await blockService.assertVersionBelongsToProfile(versionId, profileId);
    const isOwner = Boolean(user?.id && user.id === profileId);
    const blocks = await blockService.listBlocksForVersion(versionId, {
      sectionName: query.section_name,
      blockType: query.block_type,
      publicOnly: !isOwner,
    });
    return jsonSuccess(blocks, 'Blocks retrieved successfully');
  }

  if (method === 'POST' && segments.length === 0) {
    const user = await requireAuth(request);
    const profileData = profileSchemas.create.parse(await readJson(request));
    const profile = await profileService.createProfile(profileData, serviceContext(user, request));
    return jsonSuccess(profile, 'Profile created successfully', HTTP_STATUS_CODES.CREATED);
  }

  if (segments[0] === 'me') {
    const user = await requireAuth(request);
    const context = serviceContext(user, request);

    if (method === 'GET' && segments.length === 1) {
      const profile = await profileService.findById(user.id, context);
      if (!profile) return jsonError('Profile not found', HTTP_STATUS_CODES.NOT_FOUND);
      return jsonSuccess(profile, 'Profile retrieved successfully');
    }

    if (method === 'PUT' && segments.length === 1) {
      const updateData = profileSchemas.update.parse(await readJson(request));
      const profile = await profileService.updateProfile(user.id, updateData, context);
      return jsonSuccess(profile, 'Profile updated successfully');
    }

    if (method === 'DELETE' && segments.length === 1) {
      await profileService.delete(user.id, context, { soft: true });
      return jsonSuccess(null, 'Profile deleted successfully');
    }

    if (method === 'GET' && segments.length === 2 && segments[1] === 'links') {
      const links = await profileLinkService.getLinksForProfile(user.id);
      return jsonSuccess(links, 'Profile links retrieved successfully');
    }

    if (method === 'PUT' && segments.length === 2 && segments[1] === 'links') {
      const links = syncLinksSchema.parse(await readJson(request));
      const result = await profileLinkService.syncProfileLinks(user.id, links);
      return jsonSuccess(result, 'Profile links updated successfully');
    }

    if (method === 'GET' && segments.length === 2 && segments[1] === 'versions') {
      const { page, limit } = listVersionsQuerySchema.parse({
        page: url.searchParams.get('page') || undefined,
        limit: url.searchParams.get('limit') || undefined,
      });
      const result = await blockService.listVersions(user.id, { page, limit });
      return jsonSuccess(result, 'Versions retrieved successfully');
    }

    if (method === 'POST' && segments.length === 4 && segments[1] === 'versions' && segments[3] === 'restore') {
      const versionId = z.coerce.number().int().positive().parse(segments[2]);
      const result = await blockService.restoreVersion(user.id, versionId, context);
      return jsonSuccess(result, 'Version restored successfully');
    }

    if (method === 'POST' && segments.length === 2 && segments[1] === 'versions') {
      const { creations, updates, deletions } = batchVersionUpdateSchema.parse(await readJson(request));
      const result = await blockService.applyVersionUpdate(
        {
          profileId: user.id,
          creations: creations.map((c) => ({
            blockType: c.block_type,
            data: c.data,
            sectionName: c.section_name,
            sortOrder: c.sort_order,
            isVisible: c.is_visible,
          })),
          updates: updates.map((u) => ({
            parentBlockId: u.parent_block_id,
            blockType: u.block_type,
            data: u.data,
            sectionName: u.section_name,
            sortOrder: u.sort_order,
            isVisible: u.is_visible,
          })),
          deletions,
        },
        context
      );
      return jsonSuccess(result, 'Version updated successfully');
    }
  }

  if (method === 'GET' && segments.length === 1) {
    const user = await requireAuth(request);
    const identifier = requiredSegment(segments, 0);
    const includeLinks = url.searchParams.get('include_links') === 'true';
    const profile = await profileService.getProfileByIdentifier(identifier, serviceContext(user, request), {
      includeLinks,
      publicOnly: !user.id,
    });
    return jsonSuccess(profile, 'Profile retrieved successfully');
  }

  return jsonError('Not found', HTTP_STATUS_CODES.NOT_FOUND);
}

async function handleResumes(request: Request, method: string, segments: string[]) {
  const user = await requireAuth(request);
  const context = serviceContext(user, request);
  const resumeService = getResumeService();

  if (method === 'GET' && segments.length === 0) {
    const resumes = await resumeService.listMine(context);
    return jsonSuccess(resumes, 'Resumes retrieved successfully');
  }

  if (method === 'POST' && segments.length === 0) {
    const body = resumeCreateSchema.parse(await readJson(request));
    const resume = await resumeService.createMine(body, context);
    return jsonSuccess(resume, 'Resume created successfully', HTTP_STATUS_CODES.CREATED);
  }

  if (segments.length >= 1) {
    const { id } = resumeIdParamsSchema.parse({ id: requiredSegment(segments, 0) });

    if (method === 'POST' && segments.length === 2 && segments[1] === 'tailor') {
      await consumeRateLimit('tailorPerUser', user.id);
      const body = resumeTailorSchema.parse(await readJson(request));
      const proposal = await resumeService.proposeTailor(id, body, context);
      return jsonSuccess(proposal, 'Tailor proposal generated');
    }

    if (method === 'POST' && segments.length === 3 && segments[1] === 'tailor' && segments[2] === 'apply') {
      await consumeRateLimit('tailorPerUser', user.id);
      const body = resumeTailorApplySchema.parse(await readJson(request));
      const resume = await resumeService.applyTailor(id, body, context);
      return jsonSuccess(resume, 'Tailored resume created', HTTP_STATUS_CODES.CREATED);
    }

    if (method === 'POST' && segments.length === 2 && segments[1] === 'duplicate') {
      const resume = await resumeService.duplicateMine(id, context);
      return jsonSuccess(resume, 'Resume duplicated successfully', HTTP_STATUS_CODES.CREATED);
    }

    if (method === 'GET' && segments.length === 2 && segments[1] === 'pdf') {
      const { buffer, filename } = await resumeService.renderPdf(id, context);
      return pdfResponse(buffer, filename);
    }

    if (method === 'GET' && segments.length === 1) {
      const resume = await resumeService.getMine(id, context);
      return jsonSuccess(resume, 'Resume retrieved successfully');
    }

    if (method === 'PUT' && segments.length === 1) {
      const body = resumeUpdateSchema.parse(await readJson(request));
      const resume = await resumeService.updateMine(id, body, context);
      return jsonSuccess(resume, 'Resume updated successfully');
    }

    if (method === 'DELETE' && segments.length === 1) {
      await resumeService.deleteMine(id, context);
      return jsonSuccess(null, 'Resume deleted successfully');
    }
  }

  return jsonError('Not found', HTTP_STATUS_CODES.NOT_FOUND);
}

async function handleApplications(request: Request, method: string, segments: string[]) {
  const user = await requireAuth(request);
  const context = serviceContext(user, request);
  const applicationService = getApplicationService();

  if (method === 'GET' && segments.length === 0) {
    const applications = await applicationService.listMine(context);
    return jsonSuccess(applications, 'Applications retrieved successfully');
  }

  if (method === 'POST' && segments.length === 0) {
    const body = applicationCreateSchema.parse(await readJson(request));
    const application = await applicationService.createMine(body, context);
    return jsonSuccess(application, 'Application created successfully', HTTP_STATUS_CODES.CREATED);
  }

  if (segments.length === 1) {
    const { id } = applicationIdParamsSchema.parse({ id: requiredSegment(segments, 0) });

    if (method === 'GET') {
      const application = await applicationService.getMine(id, context);
      return jsonSuccess(application, 'Application retrieved successfully');
    }

    if (method === 'PUT') {
      const body = applicationUpdateSchema.parse(await readJson(request));
      const application = await applicationService.updateMine(id, body, context);
      return jsonSuccess(application, 'Application updated successfully');
    }

    if (method === 'DELETE') {
      await applicationService.deleteMine(id, context);
      return jsonSuccess(null, 'Application deleted successfully');
    }
  }

  return jsonError('Not found', HTTP_STATUS_CODES.NOT_FOUND);
}

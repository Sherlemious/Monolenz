import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { setFontLoader } from '@monolenz/resume-pdf/server';
import {
  prisma,
  ProfileBlockService,
  ProfileRepository,
  ProfileService,
  ResumeRepository,
  ResumeService,
  ApplicationRepository,
  ApplicationService,
  CoverLetterService,
  BlocksRepository,
  VersionsRepository,
  VersionBlocksRepository,
} from 'api/core';

// Installed once per server instance; the files are read only for resumes that need them.
setFontLoader(async (file) => {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const assets = (env as { ASSETS?: { fetch: typeof fetch } }).ASSETS;
    const response = await assets?.fetch(`https://assets.local/fonts/${file}`);
    if (response?.ok) return Buffer.from(await response.arrayBuffer()).toString('base64');
  } catch {
    // Not on Workers: read it from disk below.
  }
  return readFile(path.join(process.cwd(), 'public/fonts', file), 'base64');
});

let profileRepository: ProfileRepository | undefined;
let profileService: ProfileService | undefined;
let blockService: ProfileBlockService | undefined;
let resumeService: ResumeService | undefined;
let coverLetterService: CoverLetterService | undefined;
let applicationService: ApplicationService | undefined;
let versionsRepository: VersionsRepository | undefined;
let versionBlocksRepository: VersionBlocksRepository | undefined;

export function getProfileServices() {
  if (!profileRepository) {
    profileRepository = new ProfileRepository(prisma);
  }
  if (!profileService) {
    profileService = new ProfileService(profileRepository);
  }
  if (!versionsRepository) {
    versionsRepository = new VersionsRepository(prisma);
  }
  if (!versionBlocksRepository) {
    versionBlocksRepository = new VersionBlocksRepository(prisma);
  }
  if (!blockService) {
    blockService = new ProfileBlockService(
      new BlocksRepository(prisma),
      versionsRepository,
      versionBlocksRepository,
      prisma
    );
  }

  return { profileRepository, profileService, blockService };
}

export function getResumeService() {
  const { blockService } = getProfileServices();
  if (!resumeService) {
    resumeService = new ResumeService(
      new ResumeRepository(prisma),
      blockService,
      versionsRepository!,
      versionBlocksRepository!,
      prisma
    );
  }
  return resumeService;
}

export function getApplicationService() {
  if (!applicationService) {
    applicationService = new ApplicationService(new ApplicationRepository(prisma));
  }
  return applicationService;
}

export function getCoverLetterService() {
  coverLetterService ??= new CoverLetterService(getResumeService());
  return coverLetterService;
}

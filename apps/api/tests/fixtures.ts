import { randomUUID } from 'node:crypto';
import { BlockType } from '@monolenz/types/entities/blocks';
import { createBlockSchema } from '@monolenz/types/validation/block-schemas';
import {
  ApplicationRepository,
  ApplicationService,
  BlocksRepository,
  ProfileBlockService,
  ProfileRepository,
  ProfileService,
  ResumeRepository,
  ResumeService,
  VersionBlocksRepository,
  VersionsRepository,
  authService,
  prisma,
} from '../src/core';

export const PASSWORD = 'Passw0rd!x';

const versions = new VersionsRepository(prisma);
const versionBlocks = new VersionBlocksRepository(prisma);
export const profiles = new ProfileService(new ProfileRepository(prisma));
export const blocks = new ProfileBlockService(new BlocksRepository(prisma), versions, versionBlocks, prisma);
export const resumes = new ResumeService(new ResumeRepository(prisma), blocks, versions, versionBlocks, prisma);
export const applications = new ApplicationService(new ApplicationRepository(prisma));

export function unique(prefix: string) {
  return `${prefix}-${randomUUID().slice(0, 8)}`;
}

export async function createUser() {
  const email = `${unique('user')}@example.com`;
  const { user, token } = await authService.register(email, PASSWORD);
  return { ...user, token, context: { userId: user.id } };
}

export async function createPerson(profile: Record<string, unknown> = {}) {
  const user = await createUser();
  const username = unique('person');
  await prisma.profiles.create({ data: { id: user.id, username, ...profile } });
  return { ...user, username };
}

export type Person = Awaited<ReturnType<typeof createPerson>>;

export function skill(name: string, isVisible = true) {
  const parsed = createBlockSchema.parse({
    block_type: BlockType.SKILL,
    data: { name, category: 'technical' },
    is_visible: isVisible,
  });
  return { blockType: parsed.block_type, data: parsed.data as Record<string, unknown>, isVisible };
}

export function job(company: string) {
  const parsed = createBlockSchema.parse({
    block_type: BlockType.WORK_EXPERIENCE,
    data: { company_name: company, position_title: 'Engineer', start_date: '2020-01-01', achievements: ['Shipped it'] },
  });
  return { blockType: parsed.block_type, data: parsed.data as Record<string, unknown> };
}

export function save(
  person: Person,
  change: Partial<Omit<Parameters<typeof blocks.applyVersionUpdate>[0], 'profileId'>>
) {
  return blocks.applyVersionUpdate(
    { profileId: person.id, creations: [], updates: [], deletions: [], ...change },
    person.context
  );
}

export async function names(versionId: number, publicOnly = false) {
  const list = await blocks.listBlocksForVersion(versionId, { publicOnly });
  return list.map((block) => {
    const data = block.data as unknown as { name?: string; company_name?: string };
    return data.name ?? data.company_name;
  });
}

import { prisma } from '../../config/prisma';
import type { ProfileBlockService } from './profile-block.service';

/** Everything we hold about a person, for them to keep or take elsewhere (GDPR articles 15 and 20). */
export async function exportAccount(userId: string, blocks: ProfileBlockService) {
  const user = await prisma.users.findUniqueOrThrow({
    where: { id: userId },
    // Named fields only, so a secret added to the table later cannot end up in the file.
    select: {
      id: true,
      email: true,
      email_verified_at: true,
      email_reminders: true,
      created_at: true,
      subscriptions: { select: { status: true, interval: true, current_period_end: true, created_at: true } },
      usage_counters: { select: { feature: true, period: true, count: true } },
      profiles: {
        include: {
          profile_links: { include: { link_platforms: { select: { display_name: true } } } },
          versions: {
            orderBy: { id: 'desc' },
            select: {
              id: true,
              name: true,
              created_at: true,
              version_blocks_version_blocks_version_idToversions: {
                orderBy: { sort_order: 'asc' },
                select: { block_id: true, is_visible: true, section_name: true, sort_order: true },
              },
            },
          },
          resumes: { include: { resume_blocks: { orderBy: { sort_order: 'asc' } } } },
          applications: true,
          cover_letters: true,
        },
      },
    },
  });

  const { profiles: profile, ...account } = user;
  const {
    profile_links = [],
    versions = [],
    resumes = [],
    applications = [],
    cover_letters = [],
    ...about
  } = profile ?? {};
  const visits = await prisma.page_visits.groupBy({
    by: ['day', 'target', 'source'],
    where: { profile_id: userId },
    _count: { _all: true },
  });

  // Versions share most entries, so each entry is written once and referenced by id.
  const history = versions.map(({ version_blocks_version_blocks_version_idToversions: entries, ...version }) => ({
    ...version,
    entries,
  }));
  const ids = [...history.flatMap((version) => version.entries), ...resumes.flatMap((resume) => resume.resume_blocks)];
  const unique = [...new Set(ids.map((row) => row.block_id))];
  const entries = await blocks.listBlocksByIds(unique.map((blockId) => ({ blockId })));

  return {
    exported_at: new Date().toISOString(),
    account,
    profile: profile ? about : null,
    links: profile_links,
    entries: entries.map(({ id, block_type, data }) => ({ id, type: block_type, data })),
    versions: history,
    resumes,
    applications,
    cover_letters,
    visits: visits.map(({ _count, ...visit }) => ({ ...visit, visitors: _count._all })),
  };
}

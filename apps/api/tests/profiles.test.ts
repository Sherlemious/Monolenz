import { describe, expect, it } from 'vitest';
import { prisma } from '../src/core';
import { createPerson, profiles, unique } from './fixtures';

const PRIVATE = { phone: '+4915112345678', linkedin_url: 'https://www.linkedin.com/in/private-handle' };

describe('public profile privacy', () => {
  it('never returns private fields from search', async () => {
    const tag = unique('findme');
    await createPerson({ ...PRIVATE, bio: tag });
    const { data, total } = await profiles.searchProfiles({ query: tag });

    expect(total).toBe(1);
    expect(data[0]).not.toHaveProperty('phone');
    expect(data[0]).not.toHaveProperty('deleted_at');
    expect(JSON.stringify(data)).not.toContain(PRIVATE.phone);
    expect(JSON.stringify(data)).not.toContain('private-handle');
  });

  it('hides private fields and links on a public profile, but not from its owner', async () => {
    const person = await createPerson(PRIVATE);
    await prisma.profile_links.createMany({
      data: [
        { profile_id: person.id, url: 'https://public.example.com', is_public: true },
        { profile_id: person.id, url: 'https://secret.example.com', is_public: false },
      ],
    });

    const visitor = await profiles.getProfileByIdentifier(person.username, {}, { includeLinks: true });
    expect(JSON.stringify(visitor)).not.toMatch(/secret\.example|4915112345678/);
    expect(visitor?.profile_links).toHaveLength(1);

    const owner = await profiles.getProfileByIdentifier(person.username, person.context, { includeLinks: true });
    expect(owner?.phone).toBe(PRIVATE.phone);
    expect(owner?.profile_links).toHaveLength(2);
  });
});

describe('profile search', () => {
  it('matches username, name and bio, ignoring case', async () => {
    const tag = unique('zebra');
    const byName = await createPerson({ display_name: `Dr ${tag.toUpperCase()}` });
    const byBio = await createPerson({ bio: `Works on ${tag}` });
    await createPerson({ display_name: 'Somebody Else' });

    const { data } = await profiles.searchProfiles({ query: tag });
    expect(data.map((p) => p.id).sort()).toEqual([byName.id, byBio.id].sort());
    const { data: byUsername } = await profiles.searchProfiles({ query: byName.username });
    expect(byUsername.map((p) => p.id)).toEqual([byName.id]);
  });

  it('skips deleted profiles, paginates, and ignores sorting by private columns', async () => {
    const tag = unique('paged');
    for (const letter of ['a', 'b', 'c']) await createPerson({ bio: tag, display_name: letter });
    await createPerson({ bio: tag, deleted_at: new Date() });

    const page = await profiles.searchProfiles({ query: tag, page: 2, limit: 2, sort: 'display_name', order: 'asc' });
    expect(page.total).toBe(3);
    expect(page.data.map((p) => p.display_name)).toEqual(['c']);
    expect(page.meta).toMatchObject({ totalPages: 2, hasNext: false, hasPrevious: true });
    await expect(profiles.searchProfiles({ query: tag, sort: 'phone' })).resolves.toMatchObject({ total: 3 });
    await expect(profiles.searchProfiles({ query: tag, sort: 'nonsense' })).resolves.toMatchObject({ total: 3 });
  });
});

describe('editing a profile', () => {
  it('is limited to the owner and keeps usernames unique', async () => {
    const [ann, bob] = [await createPerson(), await createPerson()];
    await expect(profiles.updateProfile(ann.id, { bio: 'hacked' }, bob.context)).rejects.toMatchObject({
      statusCode: 403,
    });
    await expect(profiles.updateProfile(bob.id, { username: ann.username }, bob.context)).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(profiles.updateProfile(ann.id, { bio: 'hello' }, ann.context)).resolves.toMatchObject({
      bio: 'hello',
    });
  });
});

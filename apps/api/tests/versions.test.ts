import { describe, expect, it } from 'vitest';
import { prisma } from '../src/core';
import { blocks, createPerson, job, names, save, skill, unique } from './fixtures';

describe('saving a profile', () => {
  it('creates a new version each time and never changes an old one', async () => {
    const person = await createPerson();
    const first = await save(person, { creations: [skill('TypeScript'), job('Acme')] });
    const [ts] = await blocks.listBlocksForVersion(first.versionId, { blockType: skill('x').blockType });

    const second = await save(person, {
      creations: [skill('Rust')],
      updates: [{ parentBlockId: ts!.id, ...skill('TypeScript 5') }],
    });

    expect((await names(first.versionId)).sort()).toEqual(['Acme', 'TypeScript']);
    expect((await names(second.versionId)).sort()).toEqual(['Acme', 'Rust', 'TypeScript 5']);
    await expect(blocks.getLatestVersion(person.id)).resolves.toMatchObject({
      id: second.versionId,
      parent_version_id: first.versionId,
    });
  });

  it('removes deleted entries from the new version only', async () => {
    const person = await createPerson();
    const first = await save(person, { creations: [skill('Keep'), skill('Drop')] });
    const drop = (await blocks.listBlocksForVersion(first.versionId)).find(
      (block) => (block.data as { name?: string }).name === 'Drop'
    );
    const second = await save(person, { deletions: [drop!.id] });
    expect(await names(second.versionId)).toEqual(['Keep']);
    expect(await names(first.versionId)).toHaveLength(2);
  });

  it('keeps hidden entries out of what visitors get', async () => {
    const person = await createPerson();
    const { versionId } = await save(person, { creations: [skill('Shown'), skill('Hidden', false)] });
    expect(await names(versionId, true)).toEqual(['Shown']);
    expect((await names(versionId)).sort()).toEqual(['Hidden', 'Shown']);
  });

  it('saves a large profile with its details intact', async () => {
    const person = await createPerson();
    const many = Array.from({ length: 60 }, (_, i) => skill(`Skill ${i}`));
    const { versionId } = await save(person, { creations: [...many, job('Initech')] });
    const list = await blocks.listBlocksForVersion(versionId);
    expect(list).toHaveLength(61);
    expect(list.every((block) => block.data)).toBe(true);
    expect(list.find((block) => String(block.block_type) === 'work_experience')?.data).toMatchObject({
      company_name: 'Initech',
      achievements: ['Shipped it'],
    });
  });

  it('keeps one copy when the same entry is added twice or edited into another', async () => {
    const person = await createPerson();
    const first = await save(person, { creations: [skill('Go'), skill('Go'), skill('C')] });
    expect((await names(first.versionId)).sort()).toEqual(['C', 'Go']);

    const c = (await blocks.listBlocksForVersion(first.versionId)).find(
      (block) => (block.data as { name?: string }).name === 'C'
    );
    const second = await save(person, {
      creations: [skill('Go')],
      updates: [{ parentBlockId: c!.id, ...skill('Go') }],
    });
    expect(await names(second.versionId)).toEqual(['Go']);
  });

  it('lets several people add the same new entry at the same moment', async () => {
    const people = await Promise.all(Array.from({ length: 6 }, () => createPerson()));
    const shared = unique('Brand new skill');
    const results = await Promise.all(people.map((person) => save(person, { creations: [skill(shared)] })));
    for (const { versionId } of results) expect(await names(versionId)).toEqual([shared]);
    expect(await prisma.block_skills.count({ where: { name: shared } })).toBe(1);
  });

  it('does not deadlock when overlapping saves list the same entries in opposite order', async () => {
    const people = await Promise.all(Array.from({ length: 6 }, () => createPerson()));
    const shared = Array.from({ length: 8 }, (_, i) => skill(unique(`Overlap ${i}`)));
    const results = await Promise.all(
      people.map((person, i) => save(person, { creations: i % 2 ? shared : [...shared].reverse() }))
    );
    for (const { versionId } of results) expect(await names(versionId)).toHaveLength(8);
  });

  it("rejects saving to someone else's profile and leaves nothing behind on failure", async () => {
    const [ann, bob] = [await createPerson(), await createPerson()];
    await expect(
      blocks.applyVersionUpdate({ profileId: ann.id, creations: [], updates: [], deletions: [] }, bob.context)
    ).rejects.toMatchObject({ statusCode: 403 });

    await expect(
      save(ann, { creations: [skill('Orphan')], updates: [{ parentBlockId: 999_999_999, ...skill('x') }] })
    ).rejects.toMatchObject({ statusCode: 400 });
    await expect(blocks.getLatestVersion(ann.id)).resolves.toBeNull();
  });
});

describe('restoring a version', () => {
  it('copies the old entries into a new version and keeps history', async () => {
    const person = await createPerson();
    const first = await save(person, { creations: [skill('Old'), skill('Secret', false)] });
    const old = (await blocks.listBlocksForVersion(first.versionId)).map((block) => block.id);
    const second = await save(person, { creations: [skill('New')], deletions: old });

    const restored = await blocks.restoreVersion(person.id, first.versionId, person.context);
    expect(restored.versionId).not.toBe(first.versionId);
    expect((await names(restored.versionId)).sort()).toEqual(['Old', 'Secret']);
    expect(await names(restored.versionId, true)).toEqual(['Old']);
    expect(await names(second.versionId)).toEqual(['New']);

    const history = await blocks.listVersions(person.id, { page: 1, limit: 10 });
    expect(history).toMatchObject({ total: 3, latestVersionId: restored.versionId });
  });

  it("refuses the current version and other people's versions", async () => {
    const [ann, bob] = [await createPerson(), await createPerson()];
    const { versionId } = await save(ann, { creations: [skill('Mine')] });
    await expect(blocks.restoreVersion(ann.id, versionId, ann.context)).rejects.toMatchObject({ statusCode: 400 });
    await expect(blocks.restoreVersion(bob.id, versionId, bob.context)).rejects.toMatchObject({ statusCode: 404 });
    await expect(blocks.assertVersionBelongsToProfile(versionId, bob.id)).rejects.toMatchObject({ statusCode: 404 });
  });
});

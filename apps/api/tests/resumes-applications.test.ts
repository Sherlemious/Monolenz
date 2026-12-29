import { describe, expect, it } from 'vitest';
import { prisma } from '../src/core';
import { applications, createPerson, job, resumes, save, skill } from './fixtures';

async function personWithResume() {
  const person = await createPerson({ display_name: 'Ada Lovelace' });
  await save(person, { creations: [job('Acme'), skill('Maths'), skill('Hidden', false)] });
  const resume = await resumes.createMine({ name: 'Backend' }, person.context);
  return { person, resume };
}

describe('resumes', () => {
  it('start from the visible entries of the current profile', async () => {
    const { resume } = await personWithResume();
    expect(resume.blocks).toHaveLength(2);
    expect(resume.header.display_name).toBe('Ada Lovelace');
  });

  it('need profile content first', async () => {
    const person = await createPerson();
    await expect(resumes.createMine({}, person.context)).rejects.toMatchObject({ statusCode: 422 });
  });

  it('duplicate into an independent copy', async () => {
    const { person, resume } = await personWithResume();
    const copy = await resumes.duplicateMine(resume.id, person.context);
    expect(copy).toMatchObject({ name: 'Backend (copy)', template_id: resume.template_id });
    expect(copy.blocks.map((block) => block.id)).toEqual(resume.blocks.map((block) => block.id));

    await resumes.updateMine(copy.id, { name: 'Changed', block_ids: [copy.blocks[0]!.id] }, person.context);
    const original = await resumes.getMine(resume.id, person.context);
    expect(original.name).toBe('Backend');
    expect(original.blocks).toHaveLength(2);
  });

  it('fit the name limit when duplicating a very long name', async () => {
    const { person, resume } = await personWithResume();
    await resumes.updateMine(resume.id, { name: 'n'.repeat(255) }, person.context);
    const copy = await resumes.duplicateMine(resume.id, person.context);
    expect(copy.name).toHaveLength(255);
    expect(copy.name.endsWith(' (copy)')).toBe(true);
  });

  it('render to a real PDF', async () => {
    const { person, resume } = await personWithResume();
    const { buffer, filename } = await resumes.renderPdf(resume.id, person.context);
    expect(buffer.subarray(0, 5).toString()).toBe('%PDF-');
    expect(filename).toBe('Ada Lovelace - Backend.pdf');
  });

  it('are invisible to everyone else', async () => {
    const { resume } = await personWithResume();
    const { context } = await createPerson();
    for (const attempt of [
      () => resumes.getMine(resume.id, context),
      () => resumes.updateMine(resume.id, { name: 'x' }, context),
      () => resumes.duplicateMine(resume.id, context),
      () => resumes.renderPdf(resume.id, context),
      () => resumes.deleteMine(resume.id, context),
    ]) {
      await expect(attempt()).rejects.toMatchObject({ statusCode: 404 });
    }
  });
});

describe('applications', () => {
  it('fill in the applied date once, when the status moves to applied', async () => {
    const person = await createPerson();
    const saved = await applications.createMine({ company: 'Acme', role: 'Engineer' }, person.context);
    expect(saved).toMatchObject({ status: 'saved', applied_on: null });
    const applied = await applications.updateMine(saved.id, { status: 'applied' }, person.context);
    expect(applied.applied_on).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const moved = await applications.updateMine(
      saved.id,
      { status: 'interviewing', applied_on: '2026-01-02' },
      person.context
    );
    expect(moved.applied_on).toBe('2026-01-02');
  });

  it("cannot use or reach someone else's data", async () => {
    const { person: ann, resume } = await personWithResume();
    const bob = await createPerson();
    const mine = await applications.createMine(
      { company: 'Acme', role: 'Engineer', resume_id: resume.id },
      ann.context
    );
    expect(mine.resume?.name).toBe('Backend');
    await expect(
      applications.createMine({ company: 'X', role: 'Y', resume_id: resume.id }, bob.context)
    ).rejects.toThrow();
    await expect(applications.getMine(mine.id, bob.context)).rejects.toMatchObject({ statusCode: 404 });
    await expect(applications.updateMine(mine.id, { role: 'x' }, bob.context)).rejects.toMatchObject({
      statusCode: 404,
    });
    await expect(applications.deleteMine(mine.id, bob.context)).rejects.toMatchObject({ statusCode: 404 });
    expect(await applications.listMine(bob.context)).toEqual([]);
  });

  it('survive deleting the resume that was sent', async () => {
    const { person, resume } = await personWithResume();
    const { id } = await applications.createMine(
      { company: 'Acme', role: 'Engineer', resume_id: resume.id },
      person.context
    );
    await resumes.deleteMine(resume.id, person.context);
    await expect(applications.getMine(id, person.context)).resolves.toMatchObject({ resume: null, resume_id: null });
  });

  it('go away with the account, along with everything else', async () => {
    const { person } = await personWithResume();
    await applications.createMine({ company: 'Acme', role: 'Engineer' }, person.context);
    await prisma.users.delete({ where: { id: person.id } });
    const where = { profile_id: person.id };
    expect([
      await prisma.applications.count({ where }),
      await prisma.resumes.count({ where }),
      await prisma.versions.count({ where }),
    ]).toEqual([0, 0, 0]);
  });
});

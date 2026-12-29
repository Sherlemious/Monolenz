import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  exportAccount,
  importJsonResume,
  importResumeText,
  insightsService,
  prisma,
  sendFollowUpReminders,
} from '../src/core';
import { sourceOf } from '../src/services/domain/insights.service';
import { toFullDate } from '../src/services/domain/import.service';
import { applications, blocks, createPerson, fakeAi, job, letters, resumes, save, skill } from './fixtures';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const BROWSER = 'Mozilla/5.0 (Windows NT 10.0) Chrome/130';
const JOB = 'We need an engineer who knows SQL. '.repeat(10);

async function personWithResume() {
  const person = await createPerson({ display_name: 'Ada Lovelace' });
  await save(person, { creations: [job('Acme'), skill('SQL')] });
  return { person, resume: await resumes.createMine({ name: 'For Globex' }, person.context) };
}

describe('shared resumes', () => {
  it('works for anyone with the link and hides the private name', async () => {
    const { person, resume } = await personWithResume();
    const { share_slug } = await resumes.setShared(resume.id, true, person.context);
    const shared = await resumes.getShared(share_slug!);
    expect(shared.blocks).toHaveLength(2);
    expect(JSON.stringify(shared)).not.toContain('Globex');
    const { buffer, filename } = await resumes.renderSharedPdf(share_slug!);
    expect(buffer.subarray(0, 5).toString()).toBe('%PDF-');
    expect(filename).toBe('Ada Lovelace - Resume.pdf');
  });

  it('stops working when turned off and gets a new address when turned on again', async () => {
    const { person, resume } = await personWithResume();
    const first = await resumes.setShared(resume.id, true, person.context);
    expect(await resumes.setShared(resume.id, true, person.context)).toEqual(first);
    await resumes.setShared(resume.id, false, person.context);
    await expect(resumes.getShared(first.share_slug!)).rejects.toMatchObject({ statusCode: 404 });
    const second = await resumes.setShared(resume.id, true, person.context);
    expect(second.share_slug).not.toBe(first.share_slug);
  });

  it('is off for copies, for deleted profiles, and cannot be changed by others', async () => {
    const { person, resume } = await personWithResume();
    const { share_slug } = await resumes.setShared(resume.id, true, person.context);
    expect((await resumes.duplicateMine(resume.id, person.context)).share_slug).toBeNull();
    const other = await createPerson();
    await expect(resumes.setShared(resume.id, false, other.context)).rejects.toMatchObject({ statusCode: 404 });
    await prisma.profiles.update({ where: { id: person.id }, data: { deleted_at: new Date() } });
    await expect(resumes.getShared(share_slug!)).rejects.toMatchObject({ statusCode: 404 });
  });

  it('keeps the summary through copies and renders it', async () => {
    const { person, resume } = await personWithResume();
    await resumes.updateMine(resume.id, { summary: 'Engineer of engines.' }, person.context);
    await resumes.updateMine(resume.id, { name: 'Renamed' }, person.context);
    expect((await resumes.duplicateMine(resume.id, person.context)).summary).toBe('Engineer of engines.');
    expect((await resumes.updateMine(resume.id, { summary: '' }, person.context)).summary).toBeNull();
  });
});

describe('visitor insights', () => {
  it('counts a visitor once a day, and not the owner or crawlers', async () => {
    const { person, resume } = await personWithResume();
    const { share_slug } = await resumes.setShared(resume.id, true, person.context);
    const visit = (extra: object) =>
      insightsService.recordVisit({
        target: { username: person.username },
        ip: '10.0.0.1',
        userAgent: BROWSER,
        host: 'x.test',
        ...extra,
      });
    await visit({ referrer: 'https://www.linkedin.com/in/someone?secret=1' });
    await visit({ referrer: 'https://www.linkedin.com/feed' });
    await visit({ ip: '10.0.0.2', referrer: 'https://x.test/dashboard' });
    await visit({ ip: '10.0.0.3', viewerId: person.id });
    await visit({ ip: '10.0.0.4', userAgent: 'Googlebot/2.1' });
    await visit({ ip: '10.0.0.5', userAgent: undefined });
    await visit({ target: { username: 'nobody-here' } });
    await visit({ target: { slug: share_slug! } });

    const insights = await insightsService.getInsights(person.id);
    expect(insights.daily).toHaveLength(insights.days);
    expect(insights.daily.at(-1)).toEqual({
      date: new Date().toISOString().slice(0, 10),
      profile: 2,
      resumes: 1,
    });
    expect(insights.sources).toContainEqual({ source: 'linkedin.com', visitors: 1 });
    expect(insights.sources).toContainEqual({ source: 'Direct or unknown', visitors: 2 });
    expect(insights.resumes).toEqual([{ id: resume.id, name: 'For Globex', visitors: 1 }]);

    const stored = JSON.stringify(await prisma.page_visits.findMany({ where: { profile_id: person.id } }));
    expect(stored).not.toMatch(/10\.0\.0|Mozilla|secret/);
    await resumes.deleteMine(resume.id, person.context);
    expect((await insightsService.getInsights(person.id)).resumes).toEqual([]);
  });

  it.each([
    ['https://www.Google.com/search?q=ada', 'google.com'],
    ['javascript:alert(1)', null],
    ['not a url', null],
    ['', null],
    ['https://www.x.test/a', null],
  ])('reads the source of %s', (referrer, source) => {
    expect(sourceOf(referrer, 'x.test')).toBe(source);
  });
});

describe('importing a resume', () => {
  it('reads JSON Resume without AI and reports what it could not use', () => {
    const draft = importJsonResume({
      basics: { name: 'Ada', summary: 'Bio', location: { city: 'London', countryCode: 'GB' } },
      work: [
        { name: 'Acme', position: 'Engineer', startDate: '2020', highlights: ['Built it', ''], url: 'acme.com' },
        { name: 'No dates', position: 'Intern' },
        { name: 'No title' },
      ],
      education: [{ institution: 'UCL', studyType: 'BSc', area: 'Maths', startDate: '2010-09', score: '1,7' }],
      skills: [
        { name: 'Web', keywords: ['HTML', 'CSS', 'html'] },
        { name: 'SQL', level: 'Master' },
      ],
      languages: [{ language: 'German', fluency: 'Native speaker' }, { language: 'Dutch' }],
    });
    expect(draft.profile).toEqual({ display_name: 'Ada', bio: 'Bio', location: 'London, GB' });
    expect(draft.skipped).toEqual([{ title: 'No title', reason: 'The file does not say the job title.' }]);
    const jobs = draft.entries.filter((entry) => String(entry.block_type) === 'work_experience');
    expect(jobs[0]).toMatchObject({
      missing: [],
      data: {
        start_date: '2020-01-01',
        is_current: true,
        achievements: ['Built it'],
        company_url: 'https://acme.com/',
      },
    });
    expect(jobs[1]!.missing).toEqual(['start_date']);
    expect(jobs[1]!.data).not.toHaveProperty('start_date');
    const skills = draft.entries.filter((entry) => String(entry.block_type) === 'skill');
    expect(skills.map((entry) => entry.data)).toEqual([
      { name: 'HTML', category: 'Web' },
      { name: 'CSS', category: 'Web' },
      { name: 'SQL', category: 'Skills' },
    ]);
  });

  it('produces entries that can be saved as they are', async () => {
    const person = await createPerson();
    const draft = importJsonResume({
      work: [{ name: 'A'.repeat(400), position: 'Engineer', startDate: '2020-01', url: 'nonsense' }],
      certificates: [{ name: 'CKA', issuer: 'CNCF', date: '2021-13-45' }],
      awards: [{ title: 'Prize' }],
    });
    const { createBlockSchema } = await import('@monolenz/types/validation/block-schemas');
    const creations = draft.entries.map(({ block_type, data }) => {
      const parsed = createBlockSchema.parse({ block_type, data });
      return { blockType: parsed.block_type, data: parsed.data as Record<string, unknown> };
    });
    const { versionId } = await save(person, { creations });
    expect(await blocks.listBlocksForVersion(versionId)).toHaveLength(3);
  });

  it.each([{}, { work: 'nope', skills: [null, 3, {}] }])('refuses files with nothing in them', (resume) => {
    expect(() => importJsonResume(resume)).toThrow('could not find any resume entries');
  });

  it('reads pasted text with AI, treats it as data, and charges one action', async () => {
    const person = await createPerson();
    await expect(importResumeText(person.id, 'text')).rejects.toMatchObject({ statusCode: 503 });
    const ai = fakeAi({
      profile: { display_name: 'Ada', phone: 123 },
      work_experience: [
        { company_name: 'Acme', position_title: 'Dev', start_date: 'May 2020', location_type: 'Remote' },
      ],
      language: [{ language: 'German', proficiency: 'C1' }],
      unexpected: [{ x: 1 }],
    });
    const draft = await importResumeText(person.id, 'Ada. Dev at Acme.');
    expect(draft.entries[0]).toMatchObject({ missing: ['start_date'], data: { location_type: 'remote' } });
    expect(draft.entries[1]).toMatchObject({ data: { proficiency: 'professional' } });
    expect(String(ai.mock.calls[0]![1]!.body)).toContain('Ada. Dev at Acme.');
    expect(await prisma.usage_counters.findFirst({ where: { user_id: person.id } })).toMatchObject({ count: 1 });
  });

  it.each([
    ['2020', '2020-01-01'],
    ['2020-5', '2020-05-01'],
    ['2020-05-17T00:00:00Z', '2020-05-17'],
    ['2020-02-31', undefined],
    ['0020-01-01', undefined],
    ['Present', undefined],
    [null, undefined],
  ])('turns the date %s into %s', (given, expected) => {
    expect(toFullDate(given)).toBe(expected);
  });
});

describe('cover letters', () => {
  const body = 'Dear team,\n\nI build engines and would like to build yours. '.repeat(3);

  it('writes one from a resume, then lets the person edit, export and delete it', async () => {
    const { person, resume } = await personWithResume();
    const application = await applications.createMine({ company: 'Globex', role: 'Dev' }, person.context);
    fakeAi({ title: 'Dev at Globex', body });
    const letter = await letters.generate(person.context, {
      resume_id: resume.id,
      application_id: application.id,
      job_description: JOB,
      tone: 'warm',
    });
    expect(letter).toMatchObject({ title: 'Dev at Globex', resume_id: resume.id, application_id: application.id });
    await letters.updateMine(person.id, letter.id, { body: 'Łukasz Żółć\n\nMy version' });
    const { buffer } = await letters.renderPdf(person.id, letter.id);
    expect(buffer.subarray(0, 5).toString()).toBe('%PDF-');

    await resumes.deleteMine(resume.id, person.context);
    expect(await letters.getMine(person.id, letter.id)).toMatchObject({ resume_id: null });
    await letters.deleteMine(person.id, letter.id);
    expect(await letters.listMine(person.id)).toEqual([]);
  });

  it('does not charge for an answer it cannot use, or leak the provider error', async () => {
    const { person, resume } = await personWithResume();
    const input = { resume_id: resume.id, job_description: JOB, tone: 'warm' as const };
    fakeAi({ title: 'x' });
    await expect(letters.generate(person.context, input)).rejects.toMatchObject({ statusCode: 502 });
    fakeAi({ error: { message: 'org-secret has no credit' } }, 429);
    await expect(letters.generate(person.context, input)).rejects.toThrow(/^The AI service did not answer/);
    expect(await prisma.usage_counters.findFirst({ where: { user_id: person.id } })).toMatchObject({ count: 0 });
  });

  it("stays out of other people's things", async () => {
    const [ann, bob] = [await personWithResume(), await personWithResume()];
    const letter = await letters.createMine(ann.person.id, { title: 'Mine', body: 'x' });
    await expect(letters.getMine(bob.person.id, letter.id)).rejects.toMatchObject({ statusCode: 404 });
    await expect(letters.updateMine(bob.person.id, letter.id, { title: 'x' })).rejects.toMatchObject({
      statusCode: 404,
    });
    await expect(letters.deleteMine(bob.person.id, letter.id)).rejects.toMatchObject({ statusCode: 404 });
    await expect(
      letters.createMine(bob.person.id, { title: 'x', body: '', resume_id: ann.resume.id })
    ).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('data export', () => {
  it('contains everything the person entered and no secrets', async () => {
    const { person, resume } = await personWithResume();
    await save(person, { creations: [skill('Hidden talent', false)] });
    await applications.createMine({ company: 'Globex', role: 'Dev', notes: 'Ask for Eve' }, person.context);
    await letters.createMine(person.id, { title: 'Letter', body: 'Dear Globex' });
    const data = await exportAccount(person.id, blocks);
    expect(data.versions).toHaveLength(2);
    expect(data.entries).toHaveLength(3);
    expect(data.resumes[0]).toMatchObject({ id: resume.id });
    const text = JSON.stringify(data);
    for (const expected of [person.email, 'Acme', 'Hidden talent', 'Ask for Eve', 'Dear Globex']) {
      expect(text).toContain(expected);
    }
    expect(text).not.toMatch(/password|token_hash|visitor_hash|session_version|stripe_customer/);
  });
});

describe('follow-up reminders', () => {
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);

  it('sends one email per person for what is due today, once', async () => {
    const people = await Promise.all([createPerson(), createPerson(), createPerson()]);
    const [ann, off, unverified] = people as [
      (typeof people)[number],
      (typeof people)[number],
      (typeof people)[number],
    ];
    const verified = { email_verified_at: new Date() };
    await prisma.users.update({ where: { id: ann.id }, data: verified });
    await prisma.users.update({ where: { id: off.id }, data: { ...verified, email_reminders: false } });
    for (const person of [ann, off, unverified]) {
      for (const [company, extra] of [
        ['Acme', { follow_up_on: today }],
        ['Globex', { follow_up_on: today }],
        ['Closed', { follow_up_on: today, status: 'rejected' }],
        ['Late', { follow_up_on: yesterday }],
      ] as const) {
        await applications.createMine({ company, role: 'Dev', ...extra }, person.context);
      }
    }

    vi.stubEnv('RESEND_API_KEY', 'test-key');
    let status = 500;
    const mail = vi.fn(async (_url: string, _init: RequestInit) => new Response('{}', { status }));
    vi.stubGlobal('fetch', mail);
    const mine = () => mail.mock.calls.map(([, init]) => String(init.body)).filter((text) => text.includes(ann.email));

    expect((await sendFollowUpReminders('https://x.test')).failed).toBeGreaterThanOrEqual(1);
    status = 200;
    await sendFollowUpReminders('https://x.test');
    await sendFollowUpReminders('https://x.test');
    expect(mine()).toHaveLength(2); // one failed attempt, one delivered
    expect(mine()[1]).toMatch(/Dev at Acme.*Dev at Globex/);
    expect(mine()[1]).not.toMatch(/Closed|Late/);
    const recipients = mail.mock.calls.map(([, init]) => String(init.body)).join();
    expect(recipients).not.toContain(off.email);
    expect(recipients).not.toContain(unverified.email);
  });
});

import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type { VersionBlockDetail } from '@monolenz/types/entities';
import { cleanUrl } from '@/lib/analytics/posthog';
import { formatPrice, planFeatures } from '@/lib/billing';
import { docxToText } from '@/lib/import/docx';
import { matchJob } from '@/lib/resume/job-match';

const block = (block_type: string, data: object) => ({ block_type, data }) as unknown as VersionBlockDetail;

describe('job match', () => {
  const skills = ['Java', 'Go', 'R', 'Beekeeping'].map((name) => block('skill', { name }));
  const run = (job: string, resume: VersionBlockDetail[] = [], profile = skills) =>
    matchJob(job, { summary: '', blocks: resume }, profile);

  it('tells apart what is on the resume, only in the profile, and nowhere', () => {
    const work = block('work_experience', { achievements: ['Moved billing to kubernetes'], technologies: ['Java'] });
    expect(run('Java, Kubernetes, beekeeping and Docker', [work], [...skills, work])).toEqual({
      covered: ['Java', 'Kubernetes'],
      addable: ['Beekeeping'],
      missing: ['Docker'],
    });
  });

  it.each([
    ['We use JavaScript', 'Java'],
    ['You go the extra mile', 'Go'],
    ['Our R&D team', 'R'],
    ['You express your ideas in spring', 'Express'],
    ['Objective-C++ code', 'C'],
  ])('does not mistake "%s" for %s', (job, term) => {
    const { covered, addable, missing } = run(job);
    expect([...covered, ...addable, ...missing]).not.toContain(term);
  });

  it.each(['C++', 'C#', '.NET', 'Node.js', 'CI/CD', 'A/B Testing'])('finds %s next to punctuation', (term) => {
    expect(run(`Skills (${term}), and more.`).missing).toContain(term);
  });

  it('reads terms with special characters literally', () => {
    expect(run('Anything (at all', [], [block('skill', { name: '(at.*' })]).addable).toEqual([]);
  });
});

/** A zip archive as word processors write it, with one or more files. */
function zip(files: Record<string, string>, method: 0 | 8 = 8): ArrayBuffer {
  const parts: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const raw = Buffer.from(content);
    const data = method === 8 ? deflateRawSync(raw) : raw;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    parts.push(local, Buffer.from(name), data);
    directory.push(central, Buffer.from(name));
    offset += 30 + name.length + data.length;
  }
  const size = Buffer.concat(directory).length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(size, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...parts, ...directory, end])).buffer;
}

describe('Word documents', () => {
  const document =
    '<w:document><w:p><w:r><w:t>Ada &amp; Łukasz</w:t></w:r><w:r><w:tab/><w:t>2020 &#8211; now</w:t></w:r></w:p>' +
    '<w:p/><w:p><w:r><w:delText>removed</w:delText><w:instrText>HYPERLINK x</w:instrText><w:t>Engineer</w:t></w:r></w:p></w:document>';

  it.each([0, 8] as const)('reads the text, one line per paragraph (compression %s)', async (method) => {
    const file = zip({ '[Content_Types].xml': '<x/>', 'word/document.xml': document }, method);
    expect(await docxToText(file)).toBe('Ada & Łukasz 2020 – now\nEngineer');
  });

  it('refuses other files and archives that unpack to something huge', async () => {
    await expect(docxToText(new TextEncoder().encode('not a zip').buffer)).rejects.toThrow('Word document');
    await expect(docxToText(zip({ 'a.txt': 'x' }))).rejects.toThrow('Word document');
    await expect(docxToText(zip({ 'word/document.xml': 'a'.repeat(21 * 1024 * 1024) }))).rejects.toThrow('too large');
  });
});

describe('plans', () => {
  it('formats prices in the currency Stripe charges', () => {
    expect(formatPrice({ amount: 900, currency: 'eur' })).toBe('€9');
    expect(formatPrice({ amount: 950, currency: 'usd' })).toBe('$9.50');
    expect(formatPrice({ amount: 900, currency: 'jpy' })).toBe('¥900');
  });

  it('does not advertise AI where it is not set up', () => {
    expect(planFeatures('pro', true).join()).toMatch(/AI/);
    expect([...planFeatures('free', false), ...planFeatures('pro', false)].join()).not.toMatch(/AI/);
  });
});

describe('analytics', () => {
  it.each([
    ['https://x.test/reset-password?token=secret#a', 'https://x.test/reset-password'],
    ['https://x.test/r/AbCdEf0123456789', 'https://x.test/r/…'],
    ['/r/AbCdEf0123456789', '/r/…'],
    ['https://x.test/ada', 'https://x.test/ada'],
  ])('keeps secrets out of %s', (url, expected) => {
    expect(cleanUrl(url)).toBe(expected);
  });
});

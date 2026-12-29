import { describe, expect, it } from 'vitest';
import type { Application, Profile, ProfileLink, VersionBlockDetail } from '@monolenz/types/entities';
import { summarizeResponses } from '@/app/components/applications/statuses';
import { applicationsToCsv } from '@/lib/export/applications-csv';
import { toJsonResume } from '@/lib/export/json-resume';

function application(fields: Partial<Application>): Application {
  return {
    id: 'a1',
    profile_id: 'p1',
    company: 'Acme',
    role: 'Engineer',
    status: 'applied',
    job_url: null,
    location: null,
    resume_id: null,
    resume: null,
    applied_on: '2026-03-01',
    follow_up_on: null,
    notes: null,
    created_at: '2026-02-28T10:00:00.000Z',
    updated_at: '2026-02-28T10:00:00.000Z',
    ...fields,
  };
}

describe('applications CSV', () => {
  it('writes a header and one row per application', () => {
    const lines = applicationsToCsv([application({ resume: { id: 'r', name: 'Backend' } })]).split('\r\n');
    expect(lines[0]).toBe('\uFEFFRole,Company,Status,Location,Applied on,Follow up on,Resume,Job link,Notes,Added on');
    expect(lines[1]).toBe('Engineer,Acme,applied,,2026-03-01,,Backend,,,2026-02-28');
    expect(lines).toHaveLength(3);
  });

  it('quotes commas, quotes and line breaks', () => {
    const csv = applicationsToCsv([application({ company: 'Foo, "Bar" Inc', notes: 'one\ntwo' })]);
    expect(csv).toContain('"Foo, ""Bar"" Inc"');
    expect(csv).toContain('"one\ntwo"');
  });

  it.each(['=HYPERLINK("http://evil")', '+1', '-1', '@SUM(A1)', '\t=1'])('defuses the formula %j', (value) => {
    const csv = applicationsToCsv([application({ company: value })]);
    expect(csv).toContain(`'${value.replace(/"/g, '""')}`);
  });
});

describe('response summary', () => {
  it('counts replies and leaves out saved and withdrawn', () => {
    const statuses = ['saved', 'applied', 'applied', 'interviewing', 'rejected', 'withdrawn'] as const;
    expect(summarizeResponses(statuses.map((status) => ({ status })))).toEqual({
      sent: 4,
      heardBack: 2,
      responseRate: 50,
    });
    expect(summarizeResponses([{ status: 'saved' }]).responseRate).toBeNull();
  });
});

describe('JSON Resume export', () => {
  const profile = {
    id: 'p1',
    username: 'ada',
    display_name: 'Ada Lovelace',
    phone: '+4915112345678',
    location: 'London',
    github_url: 'https://github.com/ada',
  } as Profile;

  function block(block_type: string, data: Record<string, unknown>, is_visible = true) {
    return { id: 1, block_type, data, is_visible } as unknown as VersionBlockDetail;
  }

  it('maps sections, trims dates and drops empty fields', () => {
    const resume = toJsonResume(profile, [
      block('work_experience', {
        company_name: 'Acme',
        position_title: 'Engineer',
        start_date: '2020-01-01T00:00:00.000Z',
        end_date: '2022-01-01T00:00:00.000Z',
        is_current: true,
        achievements: [],
      }),
      block('skill', { name: 'Maths', proficiency_level: 'expert' }),
    ]);
    expect(resume.basics).toMatchObject({ name: 'Ada Lovelace', location: { address: 'London' } });
    expect(resume.work).toEqual([{ name: 'Acme', position: 'Engineer', startDate: '2020-01-01' }]);
    expect(resume.skills).toEqual([{ name: 'Maths', level: 'expert' }]);
    expect(resume).not.toHaveProperty('education');
  });

  it('leaves out hidden entries, private links and the phone number', () => {
    const links = [
      { id: 1, profile_id: 'p1', url: 'https://secret.example.com', is_public: false },
      { id: 2, profile_id: 'p1', url: 'https://github.com/ada', label: 'GitHub', is_public: true },
    ] as ProfileLink[];
    const text = JSON.stringify(toJsonResume(profile, [block('skill', { name: 'Hidden one' }, false)], links));
    expect(text).not.toMatch(/Hidden one|secret\.example|4915112345678/);
    expect(text.match(/github\.com\/ada/g)).toHaveLength(1);
  });
});

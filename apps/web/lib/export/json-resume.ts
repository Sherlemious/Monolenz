import type {
  AwardData,
  CertificationData,
  EducationData,
  LanguageData,
  Profile,
  ProfileLink,
  ProjectData,
  SkillData,
  VersionBlockDetail,
  VolunteerData,
  WorkExperienceData,
} from '@monolenz/types/entities';

/** Drop empty values so the file only contains what the person filled in. */
function compact<T extends Record<string, unknown>>(entry: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(entry).filter(
      ([, value]) => value !== null && value !== undefined && value !== '' && !(Array.isArray(value) && !value.length)
    )
  ) as Partial<T>;
}

/** The API returns dates as ISO timestamps; JSON Resume wants YYYY-MM-DD. */
function day(value: string | null | undefined): string | undefined {
  return value ? /^\d{4}-\d{2}-\d{2}/.exec(String(value))?.[0] : undefined;
}

/**
 * Convert a profile to the open JSON Resume format (https://jsonresume.org/schema),
 * which other resume tools can import. Hidden entries and private links are left out,
 * so the file never says more than the public page does.
 */
export function toJsonResume(profile: Profile, blocks: VersionBlockDetail[], links: ProfileLink[] = []) {
  const visible = blocks.filter((block) => block.is_visible !== false);
  function pick<T>(type: string): T[] {
    return visible.filter((block) => String(block.block_type) === type).map((block) => block.data as unknown as T);
  }

  const saved = links
    .filter((link) => link.is_public !== false)
    .map((link) => ({ network: link.label?.trim() || link.link_platforms?.display_name || undefined, url: link.url }));
  const legacy = [
    { network: 'LinkedIn', url: profile.linkedin_url },
    { network: 'GitHub', url: profile.github_url },
  ].filter((link) => link.url);
  const seen = new Set<string>();
  const profiles = [...saved, ...legacy]
    .filter((link) => link.url && !seen.has(link.url) && seen.add(link.url))
    .map(compact);

  return compact({
    $schema: 'https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json',
    basics: compact({
      name: profile.display_name?.trim() || profile.username,
      image: profile.profile_picture_url,
      url: profile.portfolio_url,
      summary: profile.bio,
      location: profile.location ? { address: profile.location } : undefined,
      profiles,
    }),
    work: pick<WorkExperienceData>('work_experience').map((item) =>
      compact({
        name: item.company_name,
        position: item.position_title,
        url: item.company_url,
        location: item.location,
        startDate: day(item.start_date),
        endDate: item.is_current ? undefined : day(item.end_date),
        summary: item.description,
        highlights: item.achievements,
      })
    ),
    volunteer: pick<VolunteerData>('volunteer').map((item) =>
      compact({
        organization: item.organization_name,
        position: item.role,
        startDate: day(item.start_date),
        endDate: item.is_current ? undefined : day(item.end_date),
        summary: item.description,
        highlights: item.highlights,
      })
    ),
    education: pick<EducationData>('education').map((item) =>
      compact({
        institution: item.institution_name,
        url: item.institution_url,
        area: item.field_of_study,
        studyType: item.degree_name || item.degree_type,
        startDate: day(item.start_date),
        endDate: item.is_current ? undefined : day(item.end_date),
        score: item.gpa ? String(item.gpa) : undefined,
        courses: item.relevant_coursework,
      })
    ),
    awards: pick<AwardData>('award').map((item) =>
      compact({ title: item.title, awarder: item.issuer, date: day(item.date_received), summary: item.description })
    ),
    certificates: pick<CertificationData>('certification').map((item) =>
      compact({
        name: item.name,
        issuer: item.issuing_organization,
        date: day(item.issue_date),
        url: item.credential_url,
      })
    ),
    skills: pick<SkillData>('skill').map((item) => compact({ name: item.name, level: item.proficiency_level })),
    languages: pick<LanguageData>('language').map((item) =>
      compact({ language: item.language, fluency: item.proficiency })
    ),
    projects: pick<ProjectData>('project').map((item) =>
      compact({
        name: item.name,
        description: item.description,
        url: item.url || item.repository_url,
        startDate: day(item.start_date),
        endDate: item.is_ongoing ? undefined : day(item.end_date),
        highlights: item.highlights,
        keywords: item.technologies,
      })
    ),
  });
}

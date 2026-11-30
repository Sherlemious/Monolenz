import { PrismaClient } from '@prisma/client';
import type { ApplicationStatus } from '@monolenz/types/entities';

export interface ApplicationResumeRefRecord {
  id: string;
  name: string;
}

export interface ApplicationRecord {
  id: string;
  profile_id: string;
  company: string;
  role: string;
  status: string;
  job_url: string | null;
  location: string | null;
  resume_id: string | null;
  applied_on: Date | null;
  follow_up_on: Date | null;
  notes: string | null;
  created_at: Date | null;
  updated_at: Date | null;
  resume: ApplicationResumeRefRecord | null;
}

export interface ApplicationWriteInput {
  company: string;
  role: string;
  status: ApplicationStatus;
  job_url: string | null;
  location: string | null;
  resume_id: string | null;
  applied_on: Date | null;
  follow_up_on: Date | null;
  notes: string | null;
}

export interface ApplicationPatchInput {
  company?: string;
  role?: string;
  status?: ApplicationStatus;
  job_url?: string | null;
  location?: string | null;
  resume_id?: string | null;
  applied_on?: Date | null;
  follow_up_on?: Date | null;
  notes?: string | null;
}

const includeResume = {
  resume: { select: { id: true, name: true } },
} as const;

export class ApplicationRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listByProfileId(profileId: string): Promise<ApplicationRecord[]> {
    return this.prisma.applications.findMany({
      where: { profile_id: profileId },
      include: includeResume,
      orderBy: [{ updated_at: 'desc' }],
    });
  }

  async findById(id: string): Promise<ApplicationRecord | null> {
    return this.prisma.applications.findUnique({
      where: { id },
      include: includeResume,
    });
  }

  async resumeBelongsToProfile(resumeId: string, profileId: string): Promise<boolean> {
    const resume = await this.prisma.resumes.findFirst({
      where: { id: resumeId, profile_id: profileId },
      select: { id: true },
    });
    return Boolean(resume);
  }

  async profileExists(profileId: string): Promise<boolean> {
    const profile = await this.prisma.profiles.findUnique({
      where: { id: profileId },
      select: { id: true },
    });
    return Boolean(profile);
  }

  async create(profileId: string, input: ApplicationWriteInput): Promise<ApplicationRecord> {
    return this.prisma.applications.create({
      data: {
        profile_id: profileId,
        ...input,
      },
      include: includeResume,
    });
  }

  async update(id: string, input: ApplicationPatchInput): Promise<ApplicationRecord> {
    return this.prisma.applications.update({
      where: { id },
      data: {
        ...input,
        updated_at: new Date(),
      },
      include: includeResume,
    });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.applications.delete({ where: { id } });
  }
}

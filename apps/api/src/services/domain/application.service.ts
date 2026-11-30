import { HTTP_STATUS_CODES } from '@monolenz/types/api';
import type { Application, ApplicationStatus } from '@monolenz/types/entities';
import type { ApplicationCreateInput, ApplicationUpdateInput } from '@monolenz/types/validation/application-schemas';
import { ServiceContext, ServiceError } from '../base.service';
import {
  ApplicationRecord,
  ApplicationRepository,
  ApplicationPatchInput,
  ApplicationWriteInput,
} from '../../repositories/profile/application.repository';

const APPLIED_STATUSES = new Set<ApplicationStatus>(['applied', 'interviewing', 'offer']);

function toIso(value: Date | string | null | undefined): string {
  if (!value) return new Date().toISOString();
  if (value instanceof Date) return value.toISOString();
  return value;
}

function toDateOnly(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return value.slice(0, 10);
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function toDbDate(value: string | null): Date | null {
  if (!value) return null;
  return new Date(`${value}T00:00:00.000Z`);
}

function serialize(record: ApplicationRecord): Application {
  return {
    id: record.id,
    profile_id: record.profile_id,
    company: record.company,
    role: record.role,
    status: record.status as ApplicationStatus,
    job_url: record.job_url,
    location: record.location,
    resume_id: record.resume_id,
    resume: record.resume ? { id: record.resume.id, name: record.resume.name } : null,
    applied_on: toDateOnly(record.applied_on),
    follow_up_on: toDateOnly(record.follow_up_on),
    notes: record.notes,
    created_at: toIso(record.created_at),
    updated_at: toIso(record.updated_at),
  };
}

export class ApplicationService {
  constructor(private readonly applications: ApplicationRepository) {}

  async listMine(context: ServiceContext): Promise<Application[]> {
    const profileId = this.requireUser(context);
    await this.assertProfileExists(profileId);
    const rows = await this.applications.listByProfileId(profileId);
    return rows.map(serialize);
  }

  async getMine(id: string, context: ServiceContext): Promise<Application> {
    const profileId = this.requireUser(context);
    const record = await this.requireOwned(id, profileId);
    return serialize(record);
  }

  async createMine(input: ApplicationCreateInput, context: ServiceContext): Promise<Application> {
    const profileId = this.requireUser(context);
    await this.assertProfileExists(profileId);
    const status = input.status ?? 'saved';
    await this.assertResume(input.resume_id, profileId);

    const appliedOn = input.applied_on ?? (APPLIED_STATUSES.has(status) ? todayKey() : null);
    const record = await this.applications.create(profileId, this.toWrite(input, status, appliedOn));
    return serialize(record);
  }

  async updateMine(id: string, input: ApplicationUpdateInput, context: ServiceContext): Promise<Application> {
    const profileId = this.requireUser(context);
    const existing = await this.requireOwned(id, profileId);

    if (input.resume_id) {
      await this.assertResume(input.resume_id, profileId);
    }

    const patch: ApplicationPatchInput = {};

    if (input.company !== undefined) patch.company = input.company;
    if (input.role !== undefined) patch.role = input.role;
    if (input.status !== undefined) patch.status = input.status;
    if (input.job_url !== undefined) patch.job_url = input.job_url ?? null;
    if (input.location !== undefined) patch.location = input.location ?? null;
    if (input.resume_id !== undefined) patch.resume_id = input.resume_id ?? null;
    if (input.notes !== undefined) patch.notes = input.notes ?? null;
    if (input.follow_up_on !== undefined) patch.follow_up_on = toDbDate(input.follow_up_on ?? null);

    if (input.applied_on !== undefined) {
      patch.applied_on = toDbDate(input.applied_on ?? null);
    } else if (
      input.status &&
      APPLIED_STATUSES.has(input.status) &&
      !existing.applied_on &&
      !APPLIED_STATUSES.has(existing.status as ApplicationStatus)
    ) {
      patch.applied_on = toDbDate(todayKey());
    }

    const record = await this.applications.update(id, patch);
    return serialize(record);
  }

  async deleteMine(id: string, context: ServiceContext): Promise<void> {
    const profileId = this.requireUser(context);
    await this.requireOwned(id, profileId);
    await this.applications.delete(id);
  }

  private toWrite(
    input: ApplicationCreateInput,
    status: ApplicationStatus,
    appliedOn: string | null
  ): ApplicationWriteInput {
    return {
      company: input.company,
      role: input.role,
      status,
      job_url: input.job_url ?? null,
      location: input.location ?? null,
      resume_id: input.resume_id ?? null,
      applied_on: toDbDate(appliedOn),
      follow_up_on: toDbDate(input.follow_up_on ?? null),
      notes: input.notes ?? null,
    };
  }

  private requireUser(context: ServiceContext): string {
    if (!context.userId) {
      throw new ServiceError('Authentication required', null, HTTP_STATUS_CODES.UNAUTHORIZED);
    }
    return context.userId;
  }

  private async assertProfileExists(profileId: string): Promise<void> {
    const exists = await this.applications.profileExists(profileId);
    if (!exists) {
      throw new ServiceError('Create a profile before tracking applications', null, HTTP_STATUS_CODES.NOT_FOUND);
    }
  }

  private async requireOwned(id: string, profileId: string): Promise<ApplicationRecord> {
    const record = await this.applications.findById(id);
    if (!record || record.profile_id !== profileId) {
      throw new ServiceError('Application not found', null, HTTP_STATUS_CODES.NOT_FOUND);
    }
    return record;
  }

  private async assertResume(resumeId: string | null | undefined, profileId: string): Promise<void> {
    if (!resumeId) return;
    const owned = await this.applications.resumeBelongsToProfile(resumeId, profileId);
    if (!owned) {
      throw new ServiceError('That resume is not on your profile', null, HTTP_STATUS_CODES.UNPROCESSABLE_ENTITY);
    }
  }
}

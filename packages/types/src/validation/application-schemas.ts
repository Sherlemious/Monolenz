import { z } from 'zod';
import { APPLICATION_STATUSES } from '../entities/application';

const blankToNull = (value: unknown) => (value === '' ? null : value);

const optionalText = (max: number) => z.preprocess(blankToNull, z.string().trim().max(max).nullable().optional());

const optionalUrl = z.preprocess(
  blankToNull,
  z.string().trim().url('Enter a full URL, including https://').max(500).nullable().optional()
);

const optionalDate = z.preprocess(
  blankToNull,
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date in YYYY-MM-DD format')
    .nullable()
    .optional()
);

const optionalResumeId = z.preprocess(blankToNull, z.string().uuid('Resume ID must be a UUID').nullable().optional());

export const applicationStatusSchema = z.enum(APPLICATION_STATUSES);

export const applicationCreateSchema = z.object({
  company: z.string().trim().min(1, 'Company is required').max(255),
  role: z.string().trim().min(1, 'Role is required').max(255),
  status: applicationStatusSchema.optional(),
  job_url: optionalUrl,
  location: optionalText(255),
  resume_id: optionalResumeId,
  applied_on: optionalDate,
  follow_up_on: optionalDate,
  notes: optionalText(8000),
});

export const applicationUpdateSchema = z
  .object({
    company: z.string().trim().min(1, 'Company is required').max(255).optional(),
    role: z.string().trim().min(1, 'Role is required').max(255).optional(),
    status: applicationStatusSchema.optional(),
    job_url: optionalUrl,
    location: optionalText(255),
    resume_id: optionalResumeId,
    applied_on: optionalDate,
    follow_up_on: optionalDate,
    notes: optionalText(8000),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'Provide at least one field to update',
  });

export const applicationIdParamsSchema = z.object({
  id: z.string().uuid('Application ID must be a UUID'),
});

export type ApplicationCreateInput = z.infer<typeof applicationCreateSchema>;
export type ApplicationUpdateInput = z.infer<typeof applicationUpdateSchema>;

export const applicationSchemas = {
  create: applicationCreateSchema,
  update: applicationUpdateSchema,
  idParams: applicationIdParamsSchema,
  status: applicationStatusSchema,
};

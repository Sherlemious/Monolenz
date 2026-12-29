import { z } from 'zod';

const jobDescription = z
  .string()
  .trim()
  .min(200, 'Paste a fuller job description (at least 200 characters)')
  .max(12_000, 'Job description must be 12,000 characters or less');

const optionalId = z.string().uuid().nullable().optional();

export const checkoutSchema = z.object({ interval: z.enum(['month', 'year']) });
export const billingSyncSchema = z.object({ session_id: z.string().trim().min(1).max(255) });

export const changeEmailSchema = z.object({
  email: z.string().trim().toLowerCase().max(255).email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});
export const emailTokenSchema = z.object({ token: z.string().trim().min(1).max(200) });
export const accountPreferencesSchema = z.object({ email_reminders: z.boolean() });

export const resumeShareSchema = z.object({ enabled: z.boolean() });
export const profileBadgeSchema = z.object({ hidden: z.boolean() });
export const shareSlugSchema = z.string().regex(/^[A-Za-z0-9_-]{16,32}$/, 'Unknown link');

export const importTextSchema = z.object({
  text: z
    .string()
    .trim()
    .min(100, 'There is not enough text here to read a resume from')
    .max(40_000, 'That is too long. Paste up to 40,000 characters.'),
});
export const importJsonSchema = z.object({ resume: z.record(z.unknown()) });

export const visitSchema = z.union([
  z.object({ username: z.string().min(1).max(50), referrer: z.string().max(2000).optional() }),
  z.object({ slug: shareSlugSchema, referrer: z.string().max(2000).optional() }),
]);

export const coverLetterIdSchema = z.string().uuid('Letter ID must be a UUID');
export const coverLetterCreateSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(255),
  body: z.string().max(20_000).default(''),
  resume_id: optionalId,
  application_id: optionalId,
});
export const coverLetterUpdateSchema = coverLetterCreateSchema
  .extend({ body: z.string().max(20_000) })
  .partial()
  .refine((data) => Object.values(data).some((value) => value !== undefined), 'Provide at least one field to update');
export const coverLetterGenerateSchema = z.object({
  resume_id: z.string().uuid(),
  job_description: jobDescription,
  application_id: optionalId,
  tone: z.enum(['warm', 'formal', 'direct']).default('warm'),
});

export type CoverLetterCreateInput = z.input<typeof coverLetterCreateSchema>;
export type CoverLetterUpdateInput = z.infer<typeof coverLetterUpdateSchema>;
export type CoverLetterGenerateInput = z.input<typeof coverLetterGenerateSchema>;

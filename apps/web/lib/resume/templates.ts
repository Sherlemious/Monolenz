import type { ResumeTemplateId } from '@monolenz/types/entities';
import { PRO_TEMPLATE_IDS } from '@monolenz/types/entities/billing';

export const TEMPLATES: { id: ResumeTemplateId; label: string; hint: string }[] = [
  { id: 'professional', label: 'Professional', hint: 'More space, classic headings' },
  { id: 'jake', label: 'Jake', hint: 'Dense single column, in serif' },
  { id: 'modern', label: 'Modern', hint: 'Accent color, light timeline' },
  { id: 'executive', label: 'Executive', hint: 'Generous serif for senior roles' },
];

export const isProTemplate = (id: ResumeTemplateId) => PRO_TEMPLATE_IDS.includes(id);

export const templateLabel = (id: string) => TEMPLATES.find((template) => template.id === id)?.label ?? id;

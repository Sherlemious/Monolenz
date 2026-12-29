import type { Application } from '@monolenz/types/entities';

const COLUMNS: { header: string; value: (application: Application) => string | null | undefined }[] = [
  { header: 'Role', value: (a) => a.role },
  { header: 'Company', value: (a) => a.company },
  { header: 'Status', value: (a) => a.status },
  { header: 'Location', value: (a) => a.location },
  { header: 'Applied on', value: (a) => a.applied_on },
  { header: 'Follow up on', value: (a) => a.follow_up_on },
  { header: 'Resume', value: (a) => a.resume?.name },
  { header: 'Job link', value: (a) => a.job_url },
  { header: 'Notes', value: (a) => a.notes },
  { header: 'Added on', value: (a) => a.created_at.slice(0, 10) },
];

function cell(value: string | null | undefined): string {
  let text = value ?? '';
  // Spreadsheets run cells that start like a formula; a leading quote keeps them as text.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** RFC 4180 CSV, with a BOM so Excel reads accented names as UTF-8. */
export function applicationsToCsv(applications: Application[]): string {
  const rows = [
    COLUMNS.map((column) => cell(column.header)),
    ...applications.map((application) => COLUMNS.map((column) => cell(column.value(application)))),
  ];
  return `\uFEFF${rows.map((row) => row.join(',')).join('\r\n')}\r\n`;
}

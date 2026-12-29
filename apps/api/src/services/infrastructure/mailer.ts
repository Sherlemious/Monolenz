import { Logger } from '../../utils/logger';

const logger = new Logger('Mailer');

export interface EmailMessage {
  subject: string;
  /** One paragraph per item. Plain text; it is escaped before it goes into the HTML part. */
  paragraphs: string[];
  action?: { label: string; url: string };
  footer?: string;
}

/** Whether email can be delivered at all in this environment. */
export function isMailerConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

export function renderEmail({ subject, paragraphs, action, footer }: EmailMessage): { text: string; html: string } {
  const text = [...paragraphs, action ? `${action.label}: ${action.url}` : null, footer ? `--\n${footer}` : null]
    .filter(Boolean)
    .join('\n\n');

  const body = paragraphs
    .map((p) => `<p style="margin:0 0 16px;line-height:1.55">${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
    .join('');
  const button = action
    ? `<p style="margin:24px 0"><a href="${escapeHtml(action.url)}" style="background:#1c1f24;color:#fff;text-decoration:none;padding:11px 18px;border-radius:8px;display:inline-block;font-weight:600">${escapeHtml(action.label)}</a></p>
       <p style="margin:0 0 16px;font-size:12px;color:#6b7280;word-break:break-all">Or open this address: ${escapeHtml(action.url)}</p>`
    : '';
  const note = footer
    ? `<p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #e5e7eb;font-size:12px;color:#6b7280">${escapeHtml(footer)}</p>`
    : '';
  const html = `<!doctype html><html lang="en"><body style="margin:0;background:#f7f7f5;padding:32px 16px;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;font-size:15px;color:#1c1f24"><div style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:28px"><p style="margin:0 0 20px;font-weight:700">Monolenz</p><h1 style="margin:0 0 16px;font-size:20px">${escapeHtml(subject)}</h1>${body}${button}${note}</div></body></html>`;
  return { text, html };
}

/** Returns false instead of throwing when the email could not be handed over. */
export async function sendEmail(to: string, message: EmailMessage): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.AUTH_FROM_EMAIL || 'Monolenz <noreply@monolenz.sherlemious.com>';
  if (!apiKey) {
    logger.warn('RESEND_API_KEY is not set; skipping email send', { subject: message.subject });
    return false;
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject: message.subject, ...renderEmail(message) }),
    });
    if (res.ok) return true;
    logger.error('Failed to send email', { error: new Error(`${res.status} ${await res.text()}`) });
  } catch (error) {
    logger.error('Failed to send email', { error: error as Error });
  }
  return false;
}

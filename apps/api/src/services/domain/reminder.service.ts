import { prisma } from '../../config/prisma';
import { isMailerConfigured, sendEmail } from '../infrastructure/mailer';

const BATCH = 200;
const CLOSED = ['rejected', 'withdrawn'];

/**
 * Email people whose follow-up date is today: one message per person, however many
 * roles are due. Only today counts, so turning email on never sends a backlog.
 */
export async function sendFollowUpReminders(siteUrl: string): Promise<{ sent: number; failed: number }> {
  if (!isMailerConfigured()) return { sent: 0, failed: 0 };
  const today = new Date(new Date().toISOString().slice(0, 10));
  const due = await prisma.applications.findMany({
    where: {
      follow_up_on: today,
      status: { notIn: CLOSED },
      OR: [{ reminded_on: null }, { reminded_on: { lt: today } }],
      profiles: { deleted_at: null, users: { email_reminders: true, email_verified_at: { not: null } } },
    },
    include: { profiles: { select: { users: { select: { id: true, email: true } } } } },
    orderBy: { profile_id: 'asc' },
    take: BATCH,
  });

  const people = new Map<string, typeof due>();
  for (const item of due) people.set(item.profile_id, [...(people.get(item.profile_id) ?? []), item]);

  let sent = 0;
  let failed = 0;
  for (const items of people.values()) {
    const ids = items.map((item) => item.id);
    // Marked before sending: a crash may cost one reminder, but never sends the same one twice.
    const { count } = await prisma.applications.updateMany({
      where: { id: { in: ids }, OR: [{ reminded_on: null }, { reminded_on: { lt: today } }] },
      data: { reminded_on: today },
    });
    if (count === 0) continue;

    const one = items.length === 1 ? items[0] : undefined;
    const ok = await sendEmail(items[0]!.profiles.users.email, {
      subject: one ? `Follow up with ${one.company} today` : `${items.length} applications to follow up on today`,
      paragraphs: [
        'You asked to be reminded about:',
        items.map((item) => `• ${item.role} at ${item.company}`).join('\n'),
      ],
      action: { label: 'Open applications', url: `${siteUrl.replace(/\/$/, '')}/dashboard/applications` },
      footer: 'You can turn these reminders off in your account settings.',
    });
    if (ok) {
      sent++;
    } else {
      failed++;
      await prisma.applications.updateMany({ where: { id: { in: ids } }, data: { reminded_on: null } });
    }
  }
  return { sent, failed };
}

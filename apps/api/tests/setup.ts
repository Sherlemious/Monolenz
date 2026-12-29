import { afterAll, inject } from 'vitest';
import { assertLocalDatabase } from './database';

const url = assertLocalDatabase(inject('databaseUrl'));
process.env.DATABASE_URL = url;
process.env.DATABASE_URL_UNPOOLED = url;
process.env.AUTH_SECRET = 'test-secret-that-is-at-least-32-characters';
process.env.LOG_LEVEL = 'silent';
delete process.env.RESEND_API_KEY;
delete process.env.AI_API_KEY;
for (const name of Object.keys(process.env)) if (name.startsWith('STRIPE_')) delete process.env[name];

// Tests never talk to the outside world; the ones that need a service replace this with a fake.
globalThis.fetch = async (input) => {
  throw new Error(`Unexpected network request in a test: ${input instanceof Request ? input.url : String(input)}`);
};

afterAll(async () => {
  const { prisma } = await import('../src/config/prisma');
  await prisma.$disconnect();
});

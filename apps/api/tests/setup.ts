import { afterAll, inject } from 'vitest';
import { assertLocalDatabase } from './database';

const url = assertLocalDatabase(inject('databaseUrl'));
process.env.DATABASE_URL = url;
process.env.DATABASE_URL_UNPOOLED = url;
process.env.AUTH_SECRET = 'test-secret-that-is-at-least-32-characters';
process.env.LOG_LEVEL = 'silent';
delete process.env.RESEND_API_KEY;
delete process.env.AI_API_KEY;

afterAll(async () => {
  const { prisma } = await import('../src/config/prisma');
  await prisma.$disconnect();
});

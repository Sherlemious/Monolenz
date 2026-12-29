import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { FAKE_ORIGIN, WEBHOOK_SECRET, startFakeServices } from './fake-services';
import { startTestDatabase } from '../../api/tests/database';

const webDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 3210;
const ORIGIN = `http://localhost:${PORT}`;

async function isUp() {
  return fetch(`${ORIGIN}/health`).then(
    (response) => response.ok,
    () => false
  );
}

export default async function globalSetup() {
  if (!existsSync(path.join(webDir, '.next/BUILD_ID'))) throw new Error('Run `pnpm --filter web build` first.');
  if (await isUp()) throw new Error(`Port ${PORT} is already in use.`);

  const database = await startTestDatabase();
  const services = await startFakeServices();
  const nextCli = createRequire(import.meta.url).resolve('next/dist/bin/next');
  const server = spawn(process.execPath, [nextCli, 'start', '--port', String(PORT)], {
    cwd: webDir,
    stdio: process.env.E2E_SERVER_LOGS ? 'inherit' : 'ignore',
    // Values set here win over .env files, so a developer's real settings are never used.
    env: {
      ...process.env,
      NODE_ENV: 'production',
      DATABASE_URL: database.url,
      DATABASE_URL_UNPOOLED: database.url,
      CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE: database.url,
      AUTH_SECRET: 'e2e-secret-that-is-at-least-32-characters',
      NEXT_PUBLIC_API_URL: '',
      RESEND_API_KEY: '',
      AI_API_KEY: 'test',
      AI_BASE_URL: `${FAKE_ORIGIN}/ai`,
      NEXT_PUBLIC_SITE_URL: ORIGIN,
      CRON_SECRET: 'e2e-cron',
      STRIPE_SECRET_KEY: 'sk_test',
      STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
      STRIPE_PRICE_MONTHLY: 'price_m',
      STRIPE_PRICE_YEARLY: 'price_y',
      STRIPE_API_BASE: FAKE_ORIGIN,
    },
  });

  const stop = async () => {
    if (server.exitCode === null) {
      const exited = new Promise((resolve) => server.once('exit', resolve));
      server.kill();
      await exited;
    }
    services.close();
    await database.stop();
  };

  try {
    const deadline = Date.now() + 60_000;
    while (!(await isUp())) {
      if (server.exitCode !== null || Date.now() > deadline) throw new Error('The web server did not start.');
      await new Promise((resolve) => setTimeout(resolve, 300));
    }

    // Before any test writes: the server must see a name that exists only in the test database.
    const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: database.url }) });
    const id = randomUUID();
    const username = `probe-${id.slice(0, 8)}`;
    await prisma.users.create({
      data: { id, email: `${username}@example.com`, password_hash: 'x', profiles: { create: { username } } },
    });
    const response = await fetch(`${ORIGIN}/api/v1/profiles/username/${username}/availability`);
    const body = await response.text();
    await prisma.users.delete({ where: { id } });
    await prisma.$disconnect();
    if (!/"available":\s*false/.test(body)) throw new Error(`Server is not using the test database: ${body}`);
  } catch (error) {
    await stop();
    throw error;
  }
  return stop;
}

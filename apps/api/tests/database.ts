import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const apiDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Tests create and delete accounts, so they may only ever run against a local database. */
export function assertLocalDatabase(url: string | undefined): string {
  if (!url || !LOCAL_HOSTS.has(new URL(url).hostname)) {
    throw new Error('Refusing to run tests: the database is not on this machine.');
  }
  return url;
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() =>
        address && typeof address === 'object' ? resolve(address.port) : reject(new Error('no port'))
      );
    });
  });
}

export interface TestDatabase {
  url: string;
  stop: () => Promise<void>;
}

/**
 * A migrated, empty Postgres. Uses TEST_DATABASE_URL when set (CI runs a service
 * container); otherwise starts a throwaway server, so no local setup is needed.
 */
export async function startTestDatabase(): Promise<TestDatabase> {
  let url = process.env.TEST_DATABASE_URL;
  let stop = async () => {};

  if (!url) {
    const { default: EmbeddedPostgres } = await import('embedded-postgres');
    const port = await freePort();
    const databaseDir = mkdtempSync(path.join(os.tmpdir(), 'monolenz-test-'));
    const server = new EmbeddedPostgres({
      databaseDir,
      port,
      user: 'postgres',
      password: 'postgres',
      persistent: false,
      initdbFlags: ['--encoding=UTF8', '--locale=C'],
      onLog: () => {},
    });
    await server.initialise();
    await server.start();
    await server.createDatabase('monolenz_test');
    url = `postgresql://postgres:postgres@127.0.0.1:${port}/monolenz_test`;
    stop = async () => {
      await server.stop();
      rmSync(databaseDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    };
  }

  assertLocalDatabase(url);
  try {
    // Run the CLI through node directly: works the same on Windows, without a shell.
    const prismaCli = createRequire(path.join(apiDir, 'package.json')).resolve('prisma/build/index.js');
    execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
      cwd: apiDir,
      env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url },
      stdio: 'pipe',
    });
  } catch (error) {
    await stop();
    throw error;
  }
  return { url, stop };
}

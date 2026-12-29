import type { TestProject } from 'vitest/node';
import { startTestDatabase } from './database';

declare module 'vitest' {
  interface ProvidedContext {
    databaseUrl: string;
  }
}

export default async function setup(project: TestProject) {
  const database = await startTestDatabase();
  project.provide('databaseUrl', database.url);
  return database.stop;
}

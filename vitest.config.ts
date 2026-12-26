import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vitest/config';
import { resolveTestDatabaseUrl } from './apps/server/tests/database-url.ts';

function readDatabaseUrl(): string {
  if (process.env.DATABASE_URL?.trim()) return process.env.DATABASE_URL.trim();
  const file = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(file)) {
    throw new Error('DATABASE_URL is required to run tests. Set it or provide .env.');
  }
  for (const line of fs.readFileSync(file, 'utf8').split(/\n/)) {
    if (!line || line.startsWith('#')) continue;
    const separator = line.indexOf('=');
    if (separator < 0) continue;
    const key = line.slice(0, separator).trim();
    if (key !== 'DATABASE_URL') continue;
    let value = line.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    return value;
  }
  throw new Error('DATABASE_URL is required to run tests. Set it or provide .env.');
}

const databaseUrl = resolveTestDatabaseUrl(readDatabaseUrl());
process.env.DATABASE_URL = databaseUrl;

export default defineConfig({
  test: {
    fileParallelism: false,
    globalSetup: ['./apps/server/tests/global-setup.ts'],
    setupFiles: ['./apps/server/tests/setup.ts'],
    env: {
      DATABASE_URL: databaseUrl,
    },
  },
});

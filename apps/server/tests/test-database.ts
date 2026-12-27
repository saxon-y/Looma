import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import mysql from 'mysql2/promise';
import { closeDb, getDb, getPool } from '../src/db/index.js';
import { assertTestDatabaseUrl, databaseNameFromUrl } from './database-url.js';

const BUSINESS_TABLES = [
  'comment_messages',
  'comment_threads',
  'version_snapshots',
  'document_members',
  'documents',
  'quota_ledger',
  'quota_accounts',
  'subscriptions',
  'organization_invites',
  'organization_members',
  'organizations',
  'sessions',
  'email_otps',
  'email_otp_guards',
  'captcha_challenges',
  'ai_models',
  'users',
];

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(here, '../../../drizzle');

function connectionFromUrl(dsn: string, database?: string): mysql.ConnectionOptions {
  const url = new URL(dsn);
  return {
    host: url.hostname,
    port: url.port ? Number(url.port) : 3306,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    ...(database ? { database } : {}),
    allowPublicKeyRetrieval: true,
  };
}

function readDotEnvValue(name: string): string {
  const candidates = [
    path.resolve(here, '../../../.env'),
    path.resolve(process.cwd(), '.env'),
  ];
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, 'utf8').split(/\n/)) {
      if (!line || line.startsWith('#')) continue;
      const separator = line.indexOf('=');
      if (separator < 0) continue;
      const key = line.slice(0, separator).trim();
      if (key !== name) continue;
      let value = line.slice(separator + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      return value;
    }
  }
  return '';
}

export async function ensureTestDatabase(): Promise<void> {
  const dsn = assertTestDatabaseUrl(process.env.DATABASE_URL);
  const database = databaseNameFromUrl(dsn);
  const appUser = decodeURIComponent(new URL(dsn).username);
  const rootPassword = process.env.MYSQL_ROOT_PASSWORD || readDotEnvValue('MYSQL_ROOT_PASSWORD') || 'looma-root';
  const admin = await mysql.createConnection({
    ...connectionFromUrl(dsn),
    user: 'root',
    password: rootPassword,
  });
  try {
    await admin.query(
      `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`,
    );
    await admin.query(
      `GRANT ALL PRIVILEGES ON \`${database}\`.* TO ${mysql.escape(appUser)}@'%'`,
    );
    await admin.query('FLUSH PRIVILEGES');
  } finally {
    await admin.end();
  }

  await migrate(getDb(), { migrationsFolder });
}

export async function resetTestDatabase(): Promise<void> {
  assertTestDatabaseUrl(process.env.DATABASE_URL);
  const pool = getPool();
  await pool.query('SET FOREIGN_KEY_CHECKS = 0');
  try {
    for (const table of BUSINESS_TABLES) {
      await pool.query(`TRUNCATE TABLE \`${table}\``);
    }
  } finally {
    await pool.query('SET FOREIGN_KEY_CHECKS = 1');
  }
}

export async function closeTestDatabase(): Promise<void> {
  await closeDb();
}

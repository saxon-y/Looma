import { drizzle, type MySql2Database } from 'drizzle-orm/mysql2';
import mysql from 'mysql2/promise';
import * as schema from './schema.js';

let pool: mysql.Pool | null = null;
let dbInstance: MySql2Database<typeof schema> | null = null;

function buildPoolOptions(dsn: string): mysql.PoolOptions {
  const url = new URL(dsn);
  const sslParam = url.searchParams.get('ssl');
  const isLocal =
    url.hostname === '127.0.0.1' ||
    url.hostname === 'localhost' ||
    url.hostname === '::1';

  let ssl: mysql.SslOptions | undefined;
  if (sslParam) {
    try {
      ssl = JSON.parse(sslParam) as mysql.SslOptions;
    } catch {
      if (sslParam !== 'false' && sslParam !== '0') {
        ssl = { rejectUnauthorized: true };
      }
    }
  } else if (!isLocal) {
    ssl = { rejectUnauthorized: true };
  }

  return {
    host: url.hostname,
    port: url.port ? Number(url.port) : 3306,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ''),
    connectionLimit: 10,
    maxIdle: 5,
    idleTimeout: 240_000, // Close idle connections well before 340s managed DB cutoff
    enableKeepAlive: true,
    keepAliveInitialDelay: 30_000,
    waitForConnections: true,
    charset: 'utf8mb4',
    ...(ssl ? { ssl } : {}),
  };
}

export function getPool(): mysql.Pool {
  if (!pool) {
    const dsn = process.env.DATABASE_URL;
    if (!dsn) {
      throw new Error('DATABASE_URL environment variable is required');
    }
    pool = mysql.createPool(buildPoolOptions(dsn));
  }
  return pool;
}

export function getDb(): MySql2Database<typeof schema> {
  if (!dbInstance) {
    dbInstance = drizzle(getPool(), { schema, mode: 'default' });
  }
  return dbInstance;
}

export async function closeDb(): Promise<void> {
  if (pool) {
    const p = pool;
    pool = null;
    dbInstance = null;
    await p.end();
  }
}

export async function checkDbHealth(): Promise<boolean> {
  try {
    await getPool().query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

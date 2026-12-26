import { afterAll } from 'vitest';
import { assertTestDatabaseUrl } from './database-url.js';

assertTestDatabaseUrl(process.env.DATABASE_URL);

afterAll(async () => {
  const { closeTestDatabase, resetTestDatabase } = await import('./test-database.js');
  await resetTestDatabase();
  await closeTestDatabase();
});

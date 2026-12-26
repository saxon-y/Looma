import { ensureTestDatabase, closeTestDatabase } from './test-database.js';

export async function setup(): Promise<void> {
  await ensureTestDatabase();
  await closeTestDatabase();
}

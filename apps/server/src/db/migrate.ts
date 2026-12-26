import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import '../load-env.js';
import { closeDb, getDb } from './index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(__dirname, '../../../../drizzle');

async function main() {
  const db = getDb();
  await migrate(db, { migrationsFolder });
  console.log('Database migrations applied successfully.');
}

main()
  .catch((err) => {
    console.error('Migration failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });

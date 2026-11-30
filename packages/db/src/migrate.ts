import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import { closeDatabase, getDb } from './client.js';

const here = dirname(fileURLToPath(import.meta.url));
// dist/migrate.js and src/migrate.ts both sit one level below the package root.
const migrationsFolder = resolve(here, '../migrations');

async function main(): Promise<void> {
  const started = Date.now();
  await migrate(getDb(), { migrationsFolder });
  console.info(`Migrations applied from ${migrationsFolder} in ${Date.now() - started} ms`);
}

main()
  .catch((error: unknown) => {
    console.error('Migration failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDatabase();
  });

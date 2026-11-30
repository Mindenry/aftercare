import { config } from 'dotenv';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Loads the repository `.env` from any of the places this package runs from:
 * the package directory (npm workspace scripts), `src/` under tsx, or `dist/`.
 */
const here = dirname(fileURLToPath(import.meta.url));

const candidates = [
  resolve(process.cwd(), '.env'),
  resolve(here, '../../.env'),
  resolve(here, '../../../.env'),
];

const found = candidates.find((candidate) => existsSync(candidate));
if (found) {
  config({ path: found, override: false, quiet: true });
}

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `${name} is not set. Copy .env.example to .env at the repository root (never commit it).`,
    );
  }
  return value;
}

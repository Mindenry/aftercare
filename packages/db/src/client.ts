import { drizzle, type MySql2Database } from 'drizzle-orm/mysql2';
import mysql, { type Pool } from 'mysql2/promise';
import * as schema from './schema/index.js';
import { requireEnv } from './env.js';

export type Database = MySql2Database<typeof schema>;

let pool: Pool | undefined;
let database: Database | undefined;

/**
 * mysql2 pool with UTC handling. `timezone: 'Z'` makes mysql2 interpret
 * DATETIME values as UTC instead of the process timezone, so `datetime(3)`
 * columns round-trip correctly from any machine.
 */
export function getPool(): Pool {
  if (!pool) {
    pool = mysql.createPool({
      uri: requireEnv('DATABASE_URL'),
      connectionLimit: Number(process.env.DATABASE_POOL_SIZE ?? 20),
      waitForConnections: true,
      queueLimit: 0,
      charset: 'utf8mb4',
      timezone: 'Z',
      dateStrings: false,
      decimalNumbers: false,
      supportBigNumbers: true,
      enableKeepAlive: true,
      keepAliveInitialDelay: 0,
    });
  }
  return pool;
}

export function getDb(): Database {
  if (!database) {
    database = drizzle(getPool(), {
      schema,
      mode: 'default',
      logger: process.env.DRIZZLE_LOG === 'true',
    });
  }
  return database;
}

export async function closeDatabase(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = undefined;
    database = undefined;
  }
}

/**
 * Lazy proxy so importing this module never opens a connection. The pool is
 * created on first query, after the API has loaded its configuration.
 */
export const db: Database = new Proxy({} as Database, {
  get(_target, property, receiver) {
    return Reflect.get(getDb() as object, property, receiver);
  },
  has(_target, property) {
    return Reflect.has(getDb() as object, property);
  },
}) as Database;

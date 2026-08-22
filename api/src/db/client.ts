import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

export type DbClient = PostgresJsDatabase<typeof schema>;

/**
 * Lazily-initialized singletons: one postgres.js client (max 1 connection —
 * Hyperdrive does the pooling) wrapped in a Drizzle instance.
 *
 * Connection source priority: HYPERDRIVE binding → DATABASE_URL fallback.
 */
export function getDb(): DbClient {
  const env = process.env as unknown as WorkerProcessEnv;
  const connectionString = env.HYPERDRIVE?.connectionString || env.DATABASE_URL || '';
  const client = postgres(connectionString, {
    max: 1,
    idle_timeout: 0,
    connect_timeout: 10,
  });
  return drizzle(client, { schema });
}


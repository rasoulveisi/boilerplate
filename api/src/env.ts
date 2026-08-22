import { DEFAULT_CORS_ORIGIN } from './middleware/cors';

/**
 * Worker bindings type definition.
 *
 * With `nodejs_compat` + Express there is no per-request `env` object; bindings
 * are read from `process.env` via `getWorkerBindings()`.
 *
 * ENV validation is intentionally loose here — `getAuthKeyConfig()` in auth/keys.ts
 * handles the strict secret validation at runtime (with useful error messages)
 * and provides a local-dev fallback when AUTH_JWT_SECRET is a placeholder.
 */

export type AppEnv = 'local' | 'dev' | 'production';

export interface HyperdriveBinding {
  connectionString: string;
}

export interface WorkerBindings {
  HYPERDRIVE: HyperdriveBinding;
  DATABASE_URL: string;
  APP_ENV: AppEnv;
  CORS_ORIGIN: string;
  AUTH_JWT_SECRET: string;
  AUTH_ISSUER?: string;
  AUTH_AUDIENCE?: string;
  AUTH_ACCESS_TTL_SEC?: number | string;
  AUTH_REFRESH_IDLE_DAYS?: number | string;
  AUTH_REFRESH_ABSOLUTE_DAYS?: number | string;
  GOOGLE_OAUTH_CLIENT_ID?: string;
  GOOGLE_OAUTH_CLIENT_SECRET?: string;
  GOOGLE_OAUTH_REDIRECT_URI?: string;
}

/**
 * Resolves the Worker bindings from `process.env` (workerd exposes bindings
 * there under `nodejs_compat`). Safe to call per request — it is a plain read.
 * Unset vars stay `undefined` so downstream fallbacks behave as before.
 */
export function getWorkerBindings(): WorkerBindings {
  const env = process.env as unknown as WorkerProcessEnv;
  const appEnv = env.APP_ENV === 'dev' || env.APP_ENV === 'production' ? env.APP_ENV : 'local';

  return {
    HYPERDRIVE: { connectionString: env.HYPERDRIVE?.connectionString ?? '' },
    DATABASE_URL: env.DATABASE_URL ?? '',
    APP_ENV: appEnv,
    CORS_ORIGIN: env.CORS_ORIGIN ?? DEFAULT_CORS_ORIGIN,
    AUTH_JWT_SECRET: env.AUTH_JWT_SECRET ?? '',
    AUTH_ISSUER: env.AUTH_ISSUER,
    AUTH_AUDIENCE: env.AUTH_AUDIENCE,
    AUTH_ACCESS_TTL_SEC: env.AUTH_ACCESS_TTL_SEC,
    AUTH_REFRESH_IDLE_DAYS: env.AUTH_REFRESH_IDLE_DAYS,
    AUTH_REFRESH_ABSOLUTE_DAYS: env.AUTH_REFRESH_ABSOLUTE_DAYS,
    GOOGLE_OAUTH_CLIENT_ID: env.GOOGLE_OAUTH_CLIENT_ID,
    GOOGLE_OAUTH_CLIENT_SECRET: env.GOOGLE_OAUTH_CLIENT_SECRET,
    GOOGLE_OAUTH_REDIRECT_URI: env.GOOGLE_OAUTH_REDIRECT_URI,
  };
}

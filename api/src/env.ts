/**
 * Worker bindings type definition.
 *
 * ENV validation is intentionally loose here — `getAuthKeyConfig()` in auth/keys.ts
 * handles the strict secret validation at runtime (with useful error messages)
 * and provides a local-dev fallback when AUTH_JWT_SECRET is a placeholder.
 */

export type AppEnv = 'local' | 'dev' | 'production';

export interface WorkerBindings {
  DB: D1Database;
  APP_ENV: AppEnv;
  CORS_ORIGIN: string;
  AUTH_JWT_SECRET: string;
  AUTH_ISSUER: string;
  AUTH_AUDIENCE: string;
  AUTH_ACCESS_TTL_SEC: number | string;
  AUTH_REFRESH_IDLE_DAYS: number | string;
  AUTH_REFRESH_ABSOLUTE_DAYS: number | string;
  GOOGLE_OAUTH_CLIENT_ID?: string;
  GOOGLE_OAUTH_CLIENT_SECRET?: string;
  GOOGLE_OAUTH_REDIRECT_URI?: string;
}

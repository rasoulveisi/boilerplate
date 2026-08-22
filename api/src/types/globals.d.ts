/**
 * The shape of Cloudflare Worker bindings as exposed on `process.env` when
 * running with `nodejs_compat`: plain vars surface as strings, and the
 * HYPERDRIVE binding surfaces as an object exposing `connectionString`.
 *
 * @types/node (pulled in transitively via @types/express) types `process.env`
 * as a plain string dict, so access sites cast through this interface:
 *
 *   const env = process.env as unknown as WorkerProcessEnv;
 */
interface WorkerProcessEnv {
  HYPERDRIVE?: { connectionString?: string };
  DATABASE_URL?: string;
  APP_ENV?: string;
  CORS_ORIGIN?: string;
  AUTH_JWT_SECRET?: string;
  AUTH_ISSUER?: string;
  AUTH_AUDIENCE?: string;
  AUTH_ACCESS_TTL_SEC?: string;
  AUTH_REFRESH_IDLE_DAYS?: string;
  AUTH_REFRESH_ABSOLUTE_DAYS?: string;
  GOOGLE_OAUTH_CLIENT_ID?: string;
  GOOGLE_OAUTH_CLIENT_SECRET?: string;
  GOOGLE_OAUTH_REDIRECT_URI?: string;
}

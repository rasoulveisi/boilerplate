import type { MiddlewareHandler } from 'hono';
import { getAuthKeyConfig, type AuthKeyConfig } from '../auth/keys';
import { isSessionActive } from '../auth/sessions';
import { verifyAccessToken, type AccessTokenClaims } from '../auth/tokens';
import { createDb } from '../db/client';
import type { WorkerBindings } from '../env';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: string;
  roles: string[];
  displayName?: string;
}

declare module 'hono' {
  interface ContextVariableMap {
    user: AuthenticatedUser;
    authSessionId: string;
  }
}

/** Public paths that bypass JWT verification entirely. */
function isPublicPath(path: string): boolean {
  const p = path.replace(/\/+$/, '');

  if (p === '/api/v1/health' || p === '/health') return true;

  const publicAuthPaths = new Set([
    '/api/v1/auth/register',
    '/api/v1/auth/login',
    '/api/v1/auth/refresh',
    '/api/v1/auth/oauth/exchange',
    '/api/v1/auth/google/start',
    '/api/v1/auth/google/callback',
  ]);

  return publicAuthPaths.has(p);
}

/** Safely extracts the bearer token from the Authorization header. */
function getBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader) return null;
  const normalized = authHeader.trim();
  const spaceIdx = normalized.indexOf(' ');
  if (spaceIdx === -1) return normalized; // token only
  const scheme = normalized.slice(0, spaceIdx).toLowerCase();
  if (scheme !== 'bearer') return null;
  const token = normalized.slice(spaceIdx + 1).trim();
  return token || null;
}

/**
 * Auth middleware — verifies JWT and validates the session on every protected route.
 */
export const authMiddleware: MiddlewareHandler<{ Bindings: WorkerBindings }> = async (c, next) => {
  if (isPublicPath(c.req.path)) {
    return next();
  }

  // ── Token extraction ───────────────────────────────────────────────────────
  const authHeader = c.req.header('Authorization') ?? c.req.header('authorization');
  const token = getBearerToken(authHeader);
  if (!token) {
    return c.json({ error: { code: 'unauthorized', message: 'Missing Authorization header.' } }, 401);
  }

  // ── Auth key config ────────────────────────────────────────────────────────
  let authConfig: AuthKeyConfig;
  try {
    authConfig = getAuthKeyConfig(c.env);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Auth configuration is invalid.';
    return c.json({ error: { code: 'internal_error', message: msg } }, 500);
  }

  // ── JWT verification ───────────────────────────────────────────────────────
  let claims: AccessTokenClaims;
  try {
    claims = await verifyAccessToken(authConfig, token);
  } catch {
    return c.json({ error: { code: 'unauthorized', message: 'Invalid or expired access token.' } }, 401);
  }

  // ── Session liveness check (DB round-trip) ─────────────────────────────────
  const db = createDb(c.env.DB);
  let activeSession: boolean;
  try {
    activeSession = await isSessionActive(db, claims.sid, claims.sub);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Auth session validation failed.';
    return c.json({ error: { code: 'internal_error', message: msg } }, 500);
  }

  if (!activeSession) {
    return c.json({ error: { code: 'unauthorized', message: 'Session is no longer active.' } }, 401);
  }

  // ── Set context ────────────────────────────────────────────────────────────
  const roles = claims.roles.length > 0 ? claims.roles : ['user'];
  c.set('user', {
    id: claims.sub,
    email: claims.email,
    role: roles.includes('admin') ? 'admin' : 'user',
    roles,
  });
  c.set('authSessionId', claims.sid);

  return next();
};

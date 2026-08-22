import type { RequestHandler } from 'express';
import { getAuthKeyConfig, type AuthKeyConfig } from '../auth/keys';
import { isSessionActive } from '../auth/sessions';
import { verifyAccessToken, type AccessTokenClaims } from '../auth/tokens';
import { getDb } from '../db/client';
import { getWorkerBindings } from '../env';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: string;
  roles: string[];
  displayName?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      authSessionId?: string;
    }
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
export const authMiddleware: RequestHandler = async (req, res, next) => {
  try {
    // Express strips the mount prefix from req.path (mounted at '/api'),
    // so use originalUrl / url to match against the full public path list.
    const rawUrl = req.originalUrl || req.url || '';
    const pathname = rawUrl.split('?')[0] || req.path || '';
    if (isPublicPath(pathname)) {
      return next();
    }

  // ── Token extraction ───────────────────────────────────────────────────────
  const token = getBearerToken(req.headers.authorization);
  if (!token) {
    return res
      .status(401)
      .json({ error: { code: 'unauthorized', message: 'Missing Authorization header.' } });
  }

  // ── Auth key config ────────────────────────────────────────────────────────
  const env = getWorkerBindings();
  let authConfig: AuthKeyConfig;
  try {
    authConfig = getAuthKeyConfig(env);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Auth configuration is invalid.';
    return res.status(500).json({ error: { code: 'internal_error', message: msg } });
  }

  // ── JWT verification ───────────────────────────────────────────────────────
  let claims: AccessTokenClaims;
  try {
    claims = await verifyAccessToken(authConfig, token);
  } catch {
    return res
      .status(401)
      .json({ error: { code: 'unauthorized', message: 'Invalid or expired access token.' } });
  }

  // ── Session liveness check (DB round-trip) ─────────────────────────────────
  const db = getDb();
  let activeSession: boolean;
  try {
    activeSession = await isSessionActive(db, claims.sid, claims.sub);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Auth session validation failed.';
    return res.status(500).json({ error: { code: 'internal_error', message: msg } });
  }

  if (!activeSession) {
    return res
      .status(401)
      .json({ error: { code: 'unauthorized', message: 'Session is no longer active.' } });
  }

  // ── Set request context ────────────────────────────────────────────────────
  const roles = claims.roles.length > 0 ? claims.roles : ['user'];
  req.user = {
    id: claims.sub,
    email: claims.email,
    role: roles.includes('admin') ? 'admin' : 'user',
    roles,
  };
  req.authSessionId = claims.sid;

  return next();
  } catch (err) {
    return next(err);
  }
};

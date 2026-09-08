import { Router, type Request as ExpressRequest, type Response as ExpressResponse } from 'express';
import { z } from 'zod';
import { isAuthError, AuthError } from '../auth/errors';
import { getAuthKeyConfig } from '../auth/keys';
import { hashPassword, isStrongPassword, verifyPassword } from '../auth/password';
import { checkAuthRateLimit } from '../auth/rate-limit';
import {
  createSession,
  getCredentialHashForUser,
  getUserByEmail,
  revokeSession,
  rotateSession,
  toAuthenticatedUser,
  upsertOAuthUser,
  type ResolvedUser,
} from '../auth/sessions';
import { signAccessToken } from '../auth/tokens';
import { getDb, type DbClient } from '../db/client';
import { authCredentials, users } from '../db/schema';
import { getWorkerBindings, type WorkerBindings } from '../env';

const GOOGLE_AUTHORIZATION_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_ENDPOINT = 'https://openidconnect.googleapis.com/v1/userinfo';
const GOOGLE_OAUTH_SCOPE = 'openid email profile';

// Dummy hash for constant-time login rejection (prevents user enumeration timing)
const DUMMY_PASSWORD_HASH =
  'pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA==$2ffAJAWDOjK7twSNwuk4ViIEALV8TIAHNuZwB+zAsDo=';

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  displayName: z.string().trim().min(1).max(120).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

const oauthExchangeSchema = z.object({
  code: z.string().min(1),
  state: z.string().min(1),
});

export function createAuthRoutes(): Router {
  const router = Router();

  // ── Register ──────────────────────────────────────────────────────────────
  router.post('/auth/register', async (req, res, next) => {
    try {
      const rl = checkAuthRateLimit(headerGetter(req), 'auth:register');
      if (rl.limited) {
        return res
          .status(429)
          .set('retry-after', String(rl.retryAfter))
          .json({ error: { code: 'rate_limited', message: 'Too many attempts. Retry shortly.' } });
      }

      const body: unknown = req.body;
      if (body === undefined) {
        return res
          .status(400)
          .json({ error: { code: 'invalid_request', message: 'Request body must be JSON.' } });
      }
      const parsed = registerSchema.safeParse(body);
      if (!parsed.success) {
        return res
          .status(400)
          .json({ error: { code: 'invalid_request', message: parsed.error.message } });
      }

      if (!isStrongPassword(parsed.data.password)) {
        return res.status(400).json({
          error: {
            code: 'password_too_weak',
            message: 'Password must be at least 8 characters and include a letter and a number.',
          },
        });
      }

      const email = normalizeEmail(parsed.data.email);
      const db = getDb();

      const existing = await getUserByEmail(db, email);
      if (existing) {
        return res
          .status(409)
          .json({ error: { code: 'email_taken', message: 'Email is already registered.' } });
      }

      const now = new Date().toISOString();
      const userId = crypto.randomUUID();
      const displayName = parsed.data.displayName ?? null;
      const passwordHash = await hashPassword(parsed.data.password);

      try {
        await db.transaction(async (tx) => {
          await tx
            .insert(users)
            .values({ id: userId, email, displayName, createdAt: now, updatedAt: now });
          await tx
            .insert(authCredentials)
            .values({ id: crypto.randomUUID(), userId, passwordHash, createdAt: now, updatedAt: now });
        });
      } catch (err) {
        if (isUniqueConstraintError(err)) {
          return res
            .status(409)
            .json({ error: { code: 'email_taken', message: 'Email is already registered.' } });
        }
        throw err;
      }

      const env = getWorkerBindings();
      const user: ResolvedUser = { userId, email, roles: ['user'], displayName };
      const envelope = await issueTokenEnvelope(db, env, user, req);
      return res.status(201).json(envelope);
    } catch (err) {
      return next(err);
    }
  });

  // ── Login ─────────────────────────────────────────────────────────────────
  router.post('/auth/login', async (req, res, next) => {
    try {
      const rl = checkAuthRateLimit(headerGetter(req), 'auth:login');
      if (rl.limited) {
        return res
          .status(429)
          .set('retry-after', String(rl.retryAfter))
          .json({ error: { code: 'rate_limited', message: 'Too many attempts. Retry shortly.' } });
      }

      const body: unknown = req.body;
      if (body === undefined) {
        return res
          .status(400)
          .json({ error: { code: 'invalid_request', message: 'Request body must be JSON.' } });
      }
      const parsed = loginSchema.safeParse(body);
      if (!parsed.success) {
        return res
          .status(400)
          .json({ error: { code: 'invalid_request', message: parsed.error.message } });
      }

      const db = getDb();
      const user = await getUserByEmail(db, normalizeEmail(parsed.data.email));
      if (!user) {
        // Constant-time rejection to prevent user enumeration
        await verifyPassword(parsed.data.password, DUMMY_PASSWORD_HASH);
        return res
          .status(401)
          .json({ error: { code: 'invalid_credentials', message: 'Invalid email or password.' } });
      }

      const storedHash = await getCredentialHashForUser(db, user.userId);
      if (!(await verifyPassword(parsed.data.password, storedHash ?? DUMMY_PASSWORD_HASH))) {
        return res
          .status(401)
          .json({ error: { code: 'invalid_credentials', message: 'Invalid email or password.' } });
      }

      const env = getWorkerBindings();
      return res.json(await issueTokenEnvelope(db, env, user, req));
    } catch (err) {
      return next(err);
    }
  });

  // ── Refresh ───────────────────────────────────────────────────────────────
  router.post('/auth/refresh', async (req, res, next) => {
    try {
      const rl = checkAuthRateLimit(headerGetter(req), 'auth:refresh');
      if (rl.limited) {
        return res
          .status(429)
          .set('retry-after', String(rl.retryAfter))
          .json({ error: { code: 'rate_limited', message: 'Too many attempts. Retry shortly.' } });
      }

      const body: unknown = req.body;
      if (body === undefined) {
        return res
          .status(400)
          .json({ error: { code: 'invalid_request', message: 'Request body must be JSON.' } });
      }
      const parsed = refreshSchema.safeParse(body);
      if (!parsed.success) {
        return res
          .status(400)
          .json({ error: { code: 'invalid_request', message: 'refreshToken is required.' } });
      }

      const db = getDb();
      const env = getWorkerBindings();
      const config = getAuthKeyConfig(env);
      const rotated = await rotateSession(
        db,
        {
          refreshToken: parsed.data.refreshToken,
          userAgent: headerValue(req, 'user-agent') ?? null,
          ipHash: null,
        },
        config,
      );
      const access = await signAccessToken(
        config,
        { userId: rotated.user.userId, email: rotated.user.email, roles: rotated.user.roles },
        rotated.sessionId,
      );
      return res.json({
        accessToken: access.token,
        refreshToken: rotated.refreshToken,
        sessionId: rotated.sessionId,
        accessExpiresAt: access.expiresAt,
        user: toAuthenticatedUser(rotated.user),
      });
    } catch (err) {
      if (isAuthError(err)) return authErrorResponse(res, err);
      return next(err);
    }
  });

  // ── Logout ────────────────────────────────────────────────────────────────
  router.post('/auth/logout', async (req, res, next) => {
    try {
      const sessionId = req.authSessionId;
      if (!sessionId) {
        return res
          .status(401)
          .json({ error: { code: 'unauthorized', message: 'Missing authenticated session.' } });
      }
      const db = getDb();
      await revokeSession(db, sessionId);
      return res.json({ success: true });
    } catch (err) {
      return next(err);
    }
  });

  // ── Get current user ──────────────────────────────────────────────────────
  router.get('/auth/me', (req, res) => {
    const user = req.user;
    if (!user) {
      return res
        .status(401)
        .json({ error: { code: 'unauthorized', message: 'Missing authenticated user.' } });
    }
    return res.json({ user });
  });

  // ── Google OAuth: start (returns authorization URL) ───────────────────────
  router.get('/auth/google/start', async (req, res, next) => {
    try {
      const env = getWorkerBindings();
      const config = getGoogleOAuthConfig(env);
      if (!config) {
        return res
          .status(501)
          .json({ error: { code: 'invalid_request', message: 'Google OAuth is not configured.' } });
      }

      const returnTo = resolveOAuthReturnTo(req, env);
      if (!returnTo) {
        return res
          .status(400)
          .json({ error: { code: 'invalid_request', message: 'OAuth return URL is not allowed.' } });
      }

      const state = await createOAuthState(env, returnTo);
      const authorizationUrl = new URL(GOOGLE_AUTHORIZATION_ENDPOINT);
      authorizationUrl.searchParams.set('client_id', config.clientId);
      authorizationUrl.searchParams.set('redirect_uri', config.redirectUri);
      authorizationUrl.searchParams.set('response_type', 'code');
      authorizationUrl.searchParams.set('scope', GOOGLE_OAUTH_SCOPE);
      authorizationUrl.searchParams.set('state', state);
      authorizationUrl.searchParams.set('access_type', 'offline');
      authorizationUrl.searchParams.set('prompt', 'select_account');

      return res.json({ authorizationUrl: authorizationUrl.toString(), state });
    } catch (err) {
      return next(err);
    }
  });

  // ── Google OAuth: callback (redirects back to frontend with code+state) ───
  router.get('/auth/google/callback', async (req, res, next) => {
    const code = typeof req.query.code === 'string' ? req.query.code : undefined;
    const state = typeof req.query.state === 'string' ? req.query.state : undefined;
    if (!code || !state) {
      return res.status(400).json({
        error: { code: 'invalid_request', message: 'OAuth callback is missing code or state.' },
      });
    }

    try {
      const env = getWorkerBindings();
      const parsedState = await verifyOAuthState(env, state);
      const target = new URL(parsedState.returnTo);
      target.searchParams.set('code', code);
      target.searchParams.set('state', state);
      return res.redirect(302, target.toString());
    } catch (err) {
      if (isAuthError(err)) return authErrorResponse(res, err);
      return next(err);
    }
  });

  // ── Google OAuth: exchange (frontend calls this with code+state) ──────────
  router.post('/auth/oauth/exchange', async (req, res, next) => {
    try {
      const body: unknown = req.body;
      if (body === undefined) {
        return res
          .status(400)
          .json({ error: { code: 'invalid_request', message: 'Request body must be JSON.' } });
      }
      const parsed = oauthExchangeSchema.safeParse(body);
      if (!parsed.success) {
        return res
          .status(400)
          .json({ error: { code: 'invalid_request', message: parsed.error.message } });
      }

      const env = getWorkerBindings();
      const config = getGoogleOAuthConfig(env);
      if (!config) {
        return res
          .status(501)
          .json({ error: { code: 'invalid_request', message: 'Google OAuth is not configured.' } });
      }

      const db = getDb();

      await verifyOAuthState(env, parsed.data.state);
      const googleTokens = await exchangeGoogleAuthorizationCode(config, parsed.data.code);
      const googleUser = await fetchGoogleUserInfo(googleTokens.accessToken);
      const now = new Date().toISOString();
      const user = await upsertOAuthUser(
        db,
        {
          provider: 'google',
          providerUserId: googleUser.sub,
          email: normalizeEmail(googleUser.email),
          displayName: googleUser.name,
        },
        now,
      );
      return res.json(await issueTokenEnvelope(db, env, user, req));
    } catch (err) {
      if (isAuthError(err)) return authErrorResponse(res, err);
      return next(err);
    }
  });

  return router;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

async function issueTokenEnvelope(
  db: DbClient,
  env: WorkerBindings,
  user: ResolvedUser,
  req: ExpressRequest,
) {
  const config = getAuthKeyConfig(env);
  const session = await createSession(db, user.userId, config, {
    userAgent: headerValue(req, 'user-agent') ?? null,
    ipHash: null,
  });
  const access = await signAccessToken(
    config,
    { userId: user.userId, email: user.email, roles: user.roles },
    session.sessionId,
  );
  return {
    accessToken: access.token,
    refreshToken: session.refreshToken,
    sessionId: session.sessionId,
    accessExpiresAt: access.expiresAt,
    user: toAuthenticatedUser(user),
  };
}

/** Adapts Express request headers to a Headers-like `get()` interface. */
function headerGetter(req: ExpressRequest): { get(name: string): string | undefined } {
  return { get: (name: string) => headerValue(req, name) };
}

function headerValue(req: ExpressRequest, name: string): string | undefined {
  const value = req.headers[name.toLowerCase()];
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value[0];
  return undefined;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isUniqueConstraintError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const message = err.message.toLowerCase();
  return (
    message.includes('unique constraint failed') || // sqlite wording
    message.includes('duplicate key') || // postgres: duplicate key value violates unique constraint
    message.includes('unique constraint')
  );
}

function authErrorResponse(res: ExpressResponse, err: AuthError): ExpressResponse {
  return res.status(err.statusCode).json({ error: { code: err.code, message: err.message } });
}

interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

function getGoogleOAuthConfig(env: WorkerBindings): GoogleOAuthConfig | null {
  const clientId = env.GOOGLE_OAUTH_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_OAUTH_CLIENT_SECRET?.trim();
  const redirectUri = env.GOOGLE_OAUTH_REDIRECT_URI?.trim();
  if (!clientId || !clientSecret || !redirectUri) return null;
  return { clientId, clientSecret, redirectUri };
}

interface OAuthStatePayload {
  nonce: string;
  returnTo: string;
  exp: number;
}

function resolveOAuthReturnTo(req: ExpressRequest, env: WorkerBindings): string | null {
  const host = headerValue(req, 'host');
  if (!host) return null;
  const rawUrl = req.originalUrl || req.url || '/';
  const url = new URL(`${req.protocol}://${host}${rawUrl}`);
  const requested = url.searchParams.get('returnTo');
  const origin = headerValue(req, 'origin');
  const fallback = origin ? `${origin.replace(/\/$/, '')}/auth/callback/google` : null;
  const candidate = requested || fallback;
  if (!candidate) return null;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!isAllowedOrigin(parsed.origin, env.CORS_ORIGIN)) return null;
    parsed.hash = '';
    return parsed.toString();
  } catch {
    return null;
  }
}

function isAllowedOrigin(origin: string, corsOrigins: string): boolean {
  return corsOrigins
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean)
    .some((allowed) => allowed === origin);
}

async function createOAuthState(env: WorkerBindings, returnTo: string): Promise<string> {
  const payload: OAuthStatePayload = {
    nonce: crypto.randomUUID(),
    returnTo,
    exp: Math.floor(Date.now() / 1000) + 10 * 60,
  };
  const payloadPart = base64UrlEncodeStr(JSON.stringify(payload));
  const signature = await signOAuthPayload(env, payloadPart);
  return `${payloadPart}.${signature}`;
}

async function verifyOAuthState(env: WorkerBindings, state: string): Promise<OAuthStatePayload> {
  const [payloadPart, signature, extra] = state.split('.');
  if (!payloadPart || !signature || extra !== undefined) {
    throw new AuthError('oauth_state_mismatch', 'OAuth callback state is invalid.');
  }

  const expected = await signOAuthPayload(env, payloadPart);
  if (!constantTimeEqual(signature, expected)) {
    throw new AuthError('oauth_state_mismatch', 'OAuth callback state is invalid.');
  }

  let payload: OAuthStatePayload;
  try {
    payload = JSON.parse(base64UrlDecodeStr(payloadPart)) as OAuthStatePayload;
  } catch {
    throw new AuthError('oauth_state_mismatch', 'OAuth callback state is invalid.');
  }

  if (
    typeof payload.nonce !== 'string' ||
    typeof payload.returnTo !== 'string' ||
    typeof payload.exp !== 'number' ||
    payload.exp <= Math.floor(Date.now() / 1000)
  ) {
    throw new AuthError('oauth_state_mismatch', 'OAuth callback state is invalid.');
  }

  try {
    const returnOrigin = new URL(payload.returnTo).origin;
    if (!isAllowedOrigin(returnOrigin, env.CORS_ORIGIN)) {
      throw new AuthError('oauth_state_mismatch', 'OAuth callback state is invalid.');
    }
  } catch (err) {
    if (isAuthError(err)) throw err;
    throw new AuthError('oauth_state_mismatch', 'OAuth callback state is invalid.');
  }

  return payload;
}

async function signOAuthPayload(env: WorkerBindings, payloadPart: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(env.AUTH_JWT_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadPart));
  return base64UrlEncodeBytes(new Uint8Array(sig));
}

function base64UrlEncodeStr(value: string): string {
  return base64UrlEncodeBytes(new TextEncoder().encode(value));
}

function base64UrlEncodeBytes(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecodeStr(value: string): string {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  const binary = atob(padded);
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

function constantTimeEqual(left: string, right: string): boolean {
  const l = new TextEncoder().encode(left);
  const r = new TextEncoder().encode(right);
  if (l.length !== r.length) return false;
  let diff = 0;
  for (let i = 0; i < l.length; i += 1) diff |= l[i]! ^ r[i]!;
  return diff === 0;
}

interface GoogleTokenResponse { accessToken: string; }
interface GoogleUserInfo { sub: string; email: string; name: string | null; }

async function exchangeGoogleAuthorizationCode(
  config: GoogleOAuthConfig,
  code: string,
): Promise<GoogleTokenResponse> {
  const response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: 'authorization_code',
    }),
  });
  const payload = await response.json().catch(() => null) as { access_token?: unknown } | null;
  if (!response.ok || typeof payload?.access_token !== 'string') {
    throw new AuthError('oauth_exchange_failed', 'Google authorization code exchange failed.');
  }
  return { accessToken: payload.access_token };
}

async function fetchGoogleUserInfo(accessToken: string): Promise<GoogleUserInfo> {
  const response = await fetch(GOOGLE_USERINFO_ENDPOINT, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const payload = await response.json().catch(() => null) as { sub?: unknown; email?: unknown; name?: unknown } | null;
  if (!response.ok || typeof payload?.sub !== 'string' || typeof payload.email !== 'string') {
    throw new AuthError('oauth_exchange_failed', 'Google user profile could not be loaded.');
  }
  return {
    sub: payload.sub,
    email: payload.email,
    name: typeof payload.name === 'string' ? payload.name : null,
  };
}

export { 
  createOAuthState,
  verifyOAuthState,
  isAllowedOrigin,
  normalizeEmail,
  constantTimeEqual,
  base64UrlEncodeStr,
  base64UrlDecodeStr,
};

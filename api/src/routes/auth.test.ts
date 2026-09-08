import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AuthError } from '../auth/errors';
import {
  base64UrlDecodeStr,
  base64UrlEncodeStr,
  constantTimeEqual,
  createOAuthState,
  isAllowedOrigin,
  normalizeEmail,
  verifyOAuthState,
} from './auth';
import { type WorkerBindings } from '../env';

describe('route auth helpers', () => {
  const workerBindings: WorkerBindings = {
    HYPERDRIVE: { connectionString: '' },
    DATABASE_URL: '',
    APP_ENV: 'local',
    CORS_ORIGIN: 'https://app.local,http://localhost:4200',
    AUTH_JWT_SECRET: 'local-dev-auth-jwt-secret-do-not-use-in-production',
    AUTH_ISSUER: 'cf-boilerplate-api-local',
    AUTH_AUDIENCE: 'cf-boilerplate-web',
  };

  it('normalizes user email case and whitespace', () => {
    assert.equal(normalizeEmail('  Alice@Example.COM  '), 'alice@example.com');
  });

  it('filters allowed OAuth return-to origins', () => {
    assert.equal(isAllowedOrigin('https://app.local', workerBindings.CORS_ORIGIN), true);
    assert.equal(isAllowedOrigin('https://bad.local', workerBindings.CORS_ORIGIN), false);
    assert.equal(isAllowedOrigin('https://app.local:443', workerBindings.CORS_ORIGIN), false);
  });

  it('round-trips base64url helpers without corruption', () => {
    const decoded = 'oauth-state:' + crypto.randomUUID();
    const encoded = base64UrlEncodeStr(decoded);
    assert.equal(base64UrlDecodeStr(encoded), decoded);
    assert.equal(constantTimeEqual(encoded, encoded), true);
    assert.equal(constantTimeEqual(encoded, encoded + 'x'), false);
  });

  it('creates and verifies OAuth state for allowed origins', async () => {
    const returnTo = 'https://app.local/auth/callback/google';
    const state = await createOAuthState(workerBindings, returnTo);
    const payload = await verifyOAuthState(workerBindings, state);

    assert.equal(payload.returnTo, returnTo);
    assert.equal(typeof payload.nonce, 'string');
    assert.equal(payload.nonce.length, 36);
  });

  it('rejects OAuth state with tampered signature', async () => {
    const returnTo = 'https://app.local/auth/callback/google';
    const state = await createOAuthState(workerBindings, returnTo);
    const [payloadPart, signature] = state.split('.');

    assert.ok(payloadPart);
    assert.ok(signature);
    const tampered = `${payloadPart}.${signature.slice(0, -1)}x`;

    await assert.rejects(
      async () => verifyOAuthState(workerBindings, tampered),
      (err: unknown) => {
        if (err instanceof AuthError) {
          assert.equal(err.code, 'oauth_state_mismatch');
          return true;
        }
        return false;
      },
    );
  });

  it('rejects OAuth state when return URL origin is disallowed', async () => {
    const returnTo = 'https://evil.local/auth/callback/google';
    const state = await createOAuthState(workerBindings, returnTo);

    await assert.rejects(
      async () => verifyOAuthState(workerBindings, state),
      (err: unknown) => {
        if (err instanceof AuthError) {
          assert.equal(err.code, 'oauth_state_mismatch');
          return true;
        }
        return false;
      },
    );
  });
});

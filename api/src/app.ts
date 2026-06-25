import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { WorkerBindings } from './env';
import { authMiddleware } from './middleware/auth';
import { isCorsOriginAllowed, DEFAULT_CORS_ORIGIN } from './middleware/cors';
import { createHealthRoutes } from './routes/health';
import { createAuthRoutes } from './routes/auth';
import { createMeRoutes } from './routes/me';

export function createApp() {
  const app = new Hono<{ Bindings: WorkerBindings }>();

  // ── Request ID ────────────────────────────────────────────────────────────
  app.use('*', async (c, next) => {
    c.header('x-request-id', crypto.randomUUID());
    await next();
  });

  // ── CORS ──────────────────────────────────────────────────────────────────
  app.use(
    '/api/*',
    cors({
      origin: (origin, c) => {
        const configured = c.env?.CORS_ORIGIN ?? DEFAULT_CORS_ORIGIN;
        return isCorsOriginAllowed(origin, configured) ? origin : undefined;
      },
      allowHeaders: ['Authorization', 'Content-Type'],
      allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      maxAge: 600,
    }),
  );

  // ── Auth guard (skips public routes via explicit list in middleware) ───────
  app.use('/api/*', authMiddleware);

  // ── Routes ────────────────────────────────────────────────────────────────
  app.route('/api/v1', createHealthRoutes());
  app.route('/api/v1', createAuthRoutes());
  app.route('/api/v1', createMeRoutes());

  // ── Global error handler ──────────────────────────────────────────────────
  app.onError((err, c) => {
    console.error('[unhandled]', { message: err.message });
    return c.json({ error: { code: 'internal_error', message: 'An unexpected error occurred.' } }, 500);
  });

  return app;
}

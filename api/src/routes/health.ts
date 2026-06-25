import { Hono } from 'hono';
import type { WorkerBindings } from '../env';

export function createHealthRoutes() {
  const app = new Hono<{ Bindings: WorkerBindings }>();

  app.get('/health', (c) => {
    return c.json({
      ok: true,
      service: 'cf-boilerplate-api',
      env: c.env.APP_ENV,
      ts: new Date().toISOString(),
    });
  });

  return app;
}

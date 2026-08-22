import { Router } from 'express';

export function createHealthRoutes(): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'cf-boilerplate-api',
      env: process.env.APP_ENV || 'local',
      ts: new Date().toISOString(),
    });
  });

  return router;
}

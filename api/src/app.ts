import { randomUUID } from 'node:crypto';
import cors, { type CorsOptions } from 'cors';
import express, {
  type ErrorRequestHandler,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import { authMiddleware } from './middleware/auth';
import { DEFAULT_CORS_ORIGIN, isCorsOriginAllowed } from './middleware/cors';
import { createAuthRoutes } from './routes/auth';
import { createHealthRoutes } from './routes/health';
import { createMeRoutes } from './routes/me';

export function createApp() {
  const app = express();

  // ── Request ID ────────────────────────────────────────────────────────────
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('x-request-id', randomUUID());
    next();
  });

  // ── CORS ──────────────────────────────────────────────────────────────────
  const corsOrigin = process.env.CORS_ORIGIN ?? DEFAULT_CORS_ORIGIN;
  const corsOptions: CorsOptions = {
    origin(origin, callback) {
      callback(null, isCorsOriginAllowed(origin ?? null, corsOrigin) ? origin : false);
    },
    allowedHeaders: ['Authorization', 'Content-Type'],
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    maxAge: 600,
  };
  app.use('/api', cors(corsOptions));

  // ── JSON body parsing (native stream parser to avoid iconv-lite runtime bundle issue in Workers) ──
  app.use((req: Request, res: Response, next: NextFunction) => {
    const contentType = req.headers['content-type'] || '';
    if (!contentType.includes('application/json')) {
      return next();
    }
    let data = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      data += chunk;
    });
    req.on('end', () => {
      if (!data.trim()) {
        req.body = {};
        return next();
      }
      try {
        req.body = JSON.parse(data);
        next();
      } catch {
        res.status(400).json({
          error: { code: 'invalid_request', message: 'Request body must be valid JSON.' },
        });
      }
    });
    req.on('error', (err) => next(err));
  });

  // ── Auth guard (skips public routes via explicit list in middleware) ───────
  app.use('/api', authMiddleware);

  // ── Routes ────────────────────────────────────────────────────────────────
  app.use('/api/v1', createHealthRoutes());
  app.use('/api/v1', createAuthRoutes());
  app.use('/api/v1', createMeRoutes());

  // ── Centralized error handler ─────────────────────────────────────────────
  const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    const status = typeof err?.status === 'number' ? err.status : 500;
    if (status >= 500) {
      const cause = (err as { cause?: unknown })?.cause;
      console.error('[unhandled]', {
        message: err instanceof Error ? err.message : String(err),
        cause: cause instanceof Error ? cause.message : cause,
        stack: err instanceof Error ? err.stack : undefined,
      });
    }
    res.status(status).json({
      error: {
        code: status === 400 ? 'invalid_request' : 'internal_error',
        message: status === 400 ? 'Invalid request.' : 'An unexpected error occurred.',
      },
    });
  };
  app.use(errorHandler);

  return app;
}

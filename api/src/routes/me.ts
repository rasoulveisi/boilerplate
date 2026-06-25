import { Hono } from 'hono';
import type { WorkerBindings } from '../env';
import { createDb } from '../db/client';
import { getUserById } from '../auth/sessions';

export function createMeRoutes() {
  const app = new Hono<{ Bindings: WorkerBindings }>();

  /** GET /api/v1/me — returns the authenticated user's profile from the DB. */
  app.get('/me', async (c) => {
    const authUser = c.get('user');
    if (!authUser) {
      return c.json({ error: { code: 'unauthorized', message: 'Not authenticated.' } }, 401);
    }

    const db = createDb(c.env.DB);
    const user = await getUserById(db, authUser.id);
    if (!user) {
      return c.json({ error: { code: 'not_found', message: 'User not found.' } }, 404);
    }

    return c.json({ id: user.userId, email: user.email, displayName: user.displayName });
  });

  return app;
}

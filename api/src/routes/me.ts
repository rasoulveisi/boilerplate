import { Router } from 'express';
import { getUserById } from '../auth/sessions';
import { getDb } from '../db/client';

export function createMeRoutes(): Router {
  const router = Router();

  /** GET /api/v1/me — returns the authenticated user's profile from the DB. */
  router.get('/me', async (req, res, next) => {
    try {
      const authUser = req.user;
      if (!authUser) {
        return res
          .status(401)
          .json({ error: { code: 'unauthorized', message: 'Not authenticated.' } });
      }

      const db = getDb();
      const user = await getUserById(db, authUser.id);
      if (!user) {
        return res.status(404).json({ error: { code: 'not_found', message: 'User not found.' } });
      }

      return res.json({ id: user.userId, email: user.email, displayName: user.displayName });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

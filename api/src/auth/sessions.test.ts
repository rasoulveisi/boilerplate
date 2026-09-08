import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { authRefreshTokenHistory, authSessions, users } from '../db/schema';
import { AuthError } from './errors';
import { hashToken } from './tokens';
import { isSessionExpired, rotateSession } from './sessions';

type TableKind = 'authSessions' | 'users' | 'authRefreshTokenHistory';

type FakeRow = Record<string, string | null>;

type SelectPlan = {
  authSessions: FakeRow[][];
  users: FakeRow[][];
  authRefreshTokenHistory: FakeRow[][];
};

type InsertRecord = {
  table: TableKind;
  row: FakeRow;
};

type UpdateRecord = {
  table: TableKind;
  values: Record<string, string | null>;
};

function tableKind(table: unknown): TableKind | null {
  if (table === authSessions) return 'authSessions';
  if (table === users) return 'users';
  if (table === authRefreshTokenHistory) return 'authRefreshTokenHistory';
  return null;
}

function createSessionDb(plan: {
  select: SelectPlan;
  sessions: FakeRow[];
  histories: InsertRecord[];
  updates: UpdateRecord[];
}) {
  return {
    select: () => ({
      from: (table: unknown) => {
        const kind = tableKind(table);
        if (!kind) return { where: () => ({ limit: async () => [] }) };
        return {
          where: (_condition: unknown) => ({
            limit: async (size = 1) => {
              const rows = plan.select[kind].shift() ?? [];
              return rows.slice(0, size);
            },
          }),
        };
      },
    }),
    insert: (table: unknown) => ({
      values: async (row: FakeRow) => {
        const kind = tableKind(table);
        if (!kind) return;
        if (kind === 'authRefreshTokenHistory') {
          plan.histories.push({ table: kind, row });
        }
      },
    }),
    update: (table: unknown) => ({
      set: (values: Record<string, string | null>) => {
        const kind = tableKind(table);
        if (!kind) return { where: async () => ({ returning: async () => [] }) };
        return {
          where: (_condition: unknown) => {
            const session = plan.sessions[0];
            if (kind === 'authSessions' && session) {
              plan.updates.push({ table: kind, values });
              Object.assign(session, values);
            }
            return {
            returning: async () => {
              if (kind !== 'authSessions' || !session) {
                return [];
              }

              return [{ id: session.id }];
            },
            };
          },
        };
      },
    }),
  } as const;
}

describe('session expiry checks', () => {
  it('considers a session expired after absolute expiry time', () => {
    const now = new Date('2026-09-05T12:00:00.000Z');
    const session = {
      absoluteExpiresAt: '2026-09-05T11:59:59.000Z',
      idleExpiresAt: '2026-09-06T12:00:00.000Z',
    };

    assert.equal(isSessionExpired(session, now), true);
  });

  it('considers a session expired after idle expiry time', () => {
    const now = new Date('2026-09-05T12:00:00.000Z');
    const session = {
      absoluteExpiresAt: '2026-09-06T12:00:00.000Z',
      idleExpiresAt: '2026-09-05T11:59:59.000Z',
    };

    assert.equal(isSessionExpired(session, now), true);
  });

  it('keeps a session active before any expiry boundary', () => {
    const now = new Date('2026-09-05T12:00:00.000Z');
    const session = {
      absoluteExpiresAt: '2026-09-06T12:00:00.000Z',
      idleExpiresAt: '2026-09-05T12:30:00.000Z',
    };

    assert.equal(isSessionExpired(session, now), false);
  });
});

describe('refresh token rotation behavior', () => {
  it('rotates a valid refresh token and records the new hash', async () => {
    const plainRefreshToken = 'seeded-refresh-token';
    const plainRefreshHash = await hashToken(plainRefreshToken);

    const sessionRows: FakeRow[] = [
      {
        id: 'session-1',
        userId: 'user-1',
        refreshTokenHash: plainRefreshHash,
        previousRefreshTokenHash: null,
        previousRefreshRotatedAt: null,
        absoluteExpiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        idleExpiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
        revokedAt: null,
      },
    ];

    const plan = {
      select: {
        authSessions: [sessionRows],
        users: [[{ id: 'user-1', email: 'alice@example.com', displayName: 'Alice' }]],
        authRefreshTokenHistory: [[]],
      },
      sessions: sessionRows,
      histories: [] as InsertRecord[],
      updates: [] as UpdateRecord[],
    };

    const db = createSessionDb(plan);
    const result = await rotateSession(
      db as never,
      {
        refreshToken: plainRefreshToken,
        userAgent: null,
        ipHash: null,
      },
      {
        refreshIdleDays: 30,
        refreshAbsoluteDays: 60,
      },
    );

    assert.equal(result.user.userId, 'user-1');
    assert.equal(result.sessionId, 'session-1');
    assert.notEqual(result.refreshToken, plainRefreshToken);
    assert.equal(plan.histories.length, 1);
    assert.equal(plan.histories[0]?.table, 'authRefreshTokenHistory');
    assert.equal(plan.updates[0]?.table, 'authSessions');
  });

  it('revokes and rejects a reused refresh token', async () => {
    const reusedToken = 'reused-token';
    const historicalHash = await hashToken(reusedToken);

    const historicalSession: FakeRow = {
      id: 'session-2',
      userId: 'user-2',
      refreshTokenHash: 'different-current-hash',
      previousRefreshTokenHash: null,
      previousRefreshRotatedAt: null,
      absoluteExpiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      idleExpiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      revokedAt: null,
    };

    const plan = {
      select: {
        authSessions: [[], [historicalSession]],
        users: [[]],
        authRefreshTokenHistory: [[{ sessionId: 'session-2', tokenHash: historicalHash, createdAt: new Date().toISOString() }]],
      },
      sessions: [historicalSession],
      histories: [] as InsertRecord[],
      updates: [] as UpdateRecord[],
    };

    const db = createSessionDb(plan);

    await assert.rejects(
      async () =>
        rotateSession(
          db as never,
          {
            refreshToken: reusedToken,
            userAgent: null,
            ipHash: null,
          },
          {
            refreshIdleDays: 30,
            refreshAbsoluteDays: 60,
          },
        ),
      (err: unknown) => {
        if (err instanceof AuthError) {
          assert.equal(err.code, 'token_invalid');
          return true;
        }
        return false;
      },
    );

    assert.equal(
      plan.updates.some(
        (update) => update.table === 'authSessions' && update.values.revokedAt !== null,
      ),
      true,
    );
  });
});

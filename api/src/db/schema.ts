import { integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

const timestamps = {
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
};

// Core user record — created on first login/register
export const users = sqliteTable(
  'users',
  {
    id: text('id').primaryKey(),
    email: text('email').notNull(),
    displayName: text('display_name'),
    ...timestamps,
  },
  (t) => [uniqueIndex('users_email_unique').on(t.email)],
);

// Email+password credentials (one per user, optional if using OAuth only)
export const authCredentials = sqliteTable(
  'auth_credentials',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    passwordHash: text('password_hash').notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex('auth_credentials_user_id_unique').on(t.userId)],
);

// Third-party OAuth accounts (Google, etc.)
export const authOauthAccounts = sqliteTable(
  'auth_oauth_accounts',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull(), // 'google'
    providerUserId: text('provider_user_id').notNull(),
    email: text('email'),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('auth_oauth_accounts_provider_user_unique').on(t.provider, t.providerUserId),
  ],
);

// Active refresh-token sessions
export const authSessions = sqliteTable('auth_sessions', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  refreshTokenHash: text('refresh_token_hash').notNull(),
  previousRefreshTokenHash: text('previous_refresh_token_hash'),
  previousRefreshRotatedAt: text('previous_refresh_rotated_at'),
  userAgent: text('user_agent'),
  ipHash: text('ip_hash'),
  absoluteExpiresAt: text('absolute_expires_at').notNull(),
  idleExpiresAt: text('idle_expires_at').notNull(),
  createdAt: text('created_at').notNull(),
  revokedAt: text('revoked_at'),
});

// Audit trail for all refresh token hashes — detects reuse attacks
export const authRefreshTokenHistory = sqliteTable('auth_refresh_token_history', {
  id: text('id').primaryKey(),
  sessionId: text('session_id')
    .notNull()
    .references(() => authSessions.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull(),
  createdAt: text('created_at').notNull(),
});

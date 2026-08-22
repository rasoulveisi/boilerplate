export interface AuthUser {
  id: string;
  email: string;
  displayName?: string | null;
  role?: string | null;
  roles?: string[];
}

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  sessionId?: string;
  accessExpiresAt?: string;
  user: AuthUser;
}

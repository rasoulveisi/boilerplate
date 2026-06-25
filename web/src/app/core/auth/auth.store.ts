import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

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

/**
 * Reactive auth state store — separates persistence from business logic.
 * Access token lives in-memory only. Refresh token is persisted to localStorage.
 */
@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly refreshTokenKey = 'cf_refresh_token';
  private readonly legacyTokenKey = 'cf_access_token'; // cleared on init

  private readonly tokenState = signal<string | null>(null);
  private readonly refreshTokenState = signal<string | null>(this.initRefreshToken());
  private readonly userState = signal<AuthUser | null>(null);

  readonly token = this.tokenState.asReadonly();
  readonly refreshToken = this.refreshTokenState.asReadonly();
  readonly user = this.userState.asReadonly();
  readonly isAuthenticated = computed(() => this.token() !== null);

  setToken(token: string): void {
    this.tokenState.set(token);
    this.clearLegacyToken();
  }

  setRefreshToken(token: string): void {
    this.refreshTokenState.set(token);
    this.persistRefreshToken(token);
  }

  setUser(user: AuthUser | null): void {
    this.userState.set(user ? this.normalizeUser(user) : null);
  }

  setSession(session: AuthSession): void {
    this.clearLegacyToken();
    this.tokenState.set(session.accessToken);
    this.setRefreshToken(session.refreshToken);
    this.setUser(session.user);
  }

  clear(): void {
    this.tokenState.set(null);
    this.refreshTokenState.set(null);
    this.userState.set(null);
    this.clearRefreshToken();
    this.clearLegacyToken();
  }

  private initRefreshToken(): string | null {
    if (!isPlatformBrowser(this.platformId)) return null;
    try {
      localStorage.removeItem(this.legacyTokenKey);
      return localStorage.getItem(this.refreshTokenKey);
    } catch {
      return null;
    }
  }

  private persistRefreshToken(token: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try { localStorage.setItem(this.refreshTokenKey, token); } catch { /* restricted context */ }
  }

  private clearRefreshToken(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try { localStorage.removeItem(this.refreshTokenKey); } catch { /* best effort */ }
  }

  private clearLegacyToken(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try { localStorage.removeItem(this.legacyTokenKey); } catch { /* best effort */ }
  }

  private normalizeUser(user: AuthUser): AuthUser {
    return {
      id: String(user.id),
      email: String(user.email),
      ...(user.displayName === undefined ? {} : { displayName: user.displayName }),
      ...(user.role === undefined ? {} : { role: user.role }),
      roles: Array.isArray(user.roles) ? user.roles : [],
    };
  }
}

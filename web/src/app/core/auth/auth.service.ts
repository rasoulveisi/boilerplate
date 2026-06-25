import { Injectable, computed, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { getRuntimeConfig } from '../config';
import { AuthStore, AuthSession, AuthUser } from './auth.store';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly authStore = inject(AuthStore);
  private readonly baseUrl = getRuntimeConfig().apiBaseUrl;

  private refreshPromise: Promise<void> | null = null;
  private readonly oauthStateStorageKey = 'cf_oauth_state';

  readonly isAuthenticated = this.authStore.isAuthenticated;
  readonly currentUser = this.authStore.user;
  readonly accessToken = this.authStore.token;

  /**
   * Initializes the application's auth state. Attempts to refresh the session
   * if a refresh token is present and the user is not yet authenticated.
   */
  async initialize(navigateOnSignIn = false): Promise<void> {
    if (this.authStore.token()) {
      if (navigateOnSignIn) {
        await this.router.navigate(['/']);
      }
      return;
    }

    if (!this.authStore.refreshToken()) {
      return;
    }

    try {
      await this.refresh();
      if (navigateOnSignIn && this.authStore.isAuthenticated()) {
        await this.router.navigate(['/']);
      }
    } catch {
      // Failed to auto-initialize, clear state
      this.clearSession();
    }
  }

  // ── Register ──────────────────────────────────────────────────────────────

  async register(data: { email: string; password: string; displayName?: string }): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<AuthSession>(`${this.baseUrl}/auth/register`, data),
    );
    this.storeSession(res);
  }

  // ── Login ─────────────────────────────────────────────────────────────────

  async login(credentials: { email: string; password: string }): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<AuthSession>(`${this.baseUrl}/auth/login`, credentials),
    );
    this.storeSession(res);
  }

  // ── Google OAuth ──────────────────────────────────────────────────────────

  /**
   * Calls GET /auth/google/start to initiate Google OAuth consent flow.
   */
  async signInWithGoogle(): Promise<void> {
    const returnTo = `${window.location.origin}/auth/callback/google`;
    const res = await firstValueFrom(
      this.http.get<{ authorizationUrl: string; state: string }>(
        `${this.baseUrl}/auth/google/start?returnTo=${encodeURIComponent(returnTo)}`
      ),
    );

    this.storeOAuthState(res.state);
    window.location.assign(res.authorizationUrl);
  }

  /**
   * Exchanges code and state parameter from redirect.
   */
  async exchangeOAuthCode(code: string, state: string): Promise<void> {
    if (!this.isExpectedOAuthState(state)) {
      throw new Error('OAuth callback state is invalid or has expired. Please try again.');
    }

    try {
      const res = await firstValueFrom(
        this.http.post<AuthSession>(`${this.baseUrl}/auth/oauth/exchange`, { code, state })
      );
      this.storeSession(res);
      this.clearOAuthState();
    } catch (error) {
      this.clearOAuthState();
      throw error;
    }
  }

  // ── Token Refresh ─────────────────────────────────────────────────────────

  async refresh(): Promise<void> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    const refreshToken = this.authStore.refreshToken();
    if (!refreshToken) {
      this.clearSession();
      return Promise.reject(new Error('No refresh token available.'));
    }

    this.refreshPromise = firstValueFrom(
      this.http.post<AuthSession>(`${this.baseUrl}/auth/refresh`, { refreshToken })
    )
      .then((session) => {
        this.storeSession(session);
      })
      .catch((err) => {
        this.clearSession();
        throw err;
      })
      .finally(() => {
        this.refreshPromise = null;
      });

    return this.refreshPromise;
  }

  // ── Logout ────────────────────────────────────────────────────────────────

  async logout(): Promise<void> {
    const accessToken = this.authStore.token();
    if (accessToken) {
      try {
        await firstValueFrom(
          this.http.post(
            `${this.baseUrl}/auth/logout`,
            {},
            { headers: new HttpHeaders({ Authorization: `Bearer ${accessToken}` }) }
          )
        );
      } catch {
        // Logout on API is best-effort. Local cleanup is what matters.
      }
    }
    this.clearSession();
    await this.router.navigate(['/login']);
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  clearSession(): void {
    this.authStore.clear();
  }

  private storeSession(session: AuthSession): void {
    this.authStore.setSession(session);
  }

  private storeOAuthState(state: string): void {
    if (typeof sessionStorage === 'undefined') return;
    try {
      sessionStorage.setItem(this.oauthStateStorageKey, state);
    } catch { /* session storage blocked */ }
  }

  private isExpectedOAuthState(state: string): boolean {
    if (typeof sessionStorage === 'undefined') return false;
    try {
      return sessionStorage.getItem(this.oauthStateStorageKey) === state;
    } catch {
      return false;
    }
  }

  private clearOAuthState(): void {
    if (typeof sessionStorage === 'undefined') return;
    try {
      sessionStorage.removeItem(this.oauthStateStorageKey);
    } catch { /* best effort */ }
  }
}

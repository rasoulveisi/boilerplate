import { getRuntimeConfig } from './config';
import { AuthSession } from './types';

const REFRESH_TOKEN_KEY = 'cf_refresh_token';
const OAUTH_STATE_KEY = 'cf_oauth_state';

export function getStoredRefreshToken(): string | null {
  try {
    return localStorage.getItem(REFRESH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredRefreshToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(REFRESH_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(REFRESH_TOKEN_KEY);
    }
  } catch {
    // LocalStorage unavailable
  }
}

export function getStoredOAuthState(): string | null {
  try {
    return sessionStorage.getItem(OAUTH_STATE_KEY);
  } catch {
    return null;
  }
}

export function setStoredOAuthState(state: string | null): void {
  try {
    if (state) {
      sessionStorage.setItem(OAUTH_STATE_KEY, state);
    } else {
      sessionStorage.removeItem(OAUTH_STATE_KEY);
    }
  } catch {
    // SessionStorage unavailable
  }
}

async function apiRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const baseUrl = getRuntimeConfig().apiBaseUrl.replace(/\/$/, '');
  const url = `${baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body && typeof options.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errorMsg = data?.error?.message || response.statusText || 'An error occurred';
    throw new Error(errorMsg);
  }

  return data as T;
}

export const api = {
  register: (payload: { email: string; password: string; displayName?: string }) =>
    apiRequest<AuthSession>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    apiRequest<AuthSession>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  refresh: (refreshToken: string) =>
    apiRequest<AuthSession>('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    }),

  logout: (accessToken: string) =>
    apiRequest<void>('/auth/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    }),

  getGoogleAuthUrl: (returnTo: string) =>
    apiRequest<{ authorizationUrl: string; state: string }>(
      `/auth/google/start?returnTo=${encodeURIComponent(returnTo)}`
    ),

  exchangeGoogleCode: (code: string, state: string) =>
    apiRequest<AuthSession>('/auth/oauth/exchange', {
      method: 'POST',
      body: JSON.stringify({ code, state }),
    }),
};

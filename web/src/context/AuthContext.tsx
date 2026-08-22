import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { AuthUser, AuthSession } from '../types';
import {
  api,
  getStoredRefreshToken,
  setStoredRefreshToken,
  getStoredOAuthState,
  setStoredOAuthState,
} from '../api';

interface AuthContextType {
  user: AuthUser | null;
  token: string | null;
  isLoading: boolean;
  login: (credentials: { email: string; password: string }) => Promise<void>;
  register: (payload: { email: string; password: string; displayName?: string }) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  exchangeGoogleCode: (code: string, state: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const refreshPromiseRef = useRef<Promise<void> | null>(null);

  const applySession = useCallback((session: AuthSession) => {
    setToken(session.accessToken);
    setUser(session.user);
    setStoredRefreshToken(session.refreshToken);
  }, []);

  const clearSession = useCallback(() => {
    setToken(null);
    setUser(null);
    setStoredRefreshToken(null);
  }, []);

  const refresh = useCallback(async (): Promise<void> => {
    if (refreshPromiseRef.current) {
      return refreshPromiseRef.current;
    }

    const storedRefreshToken = getStoredRefreshToken();
    if (!storedRefreshToken) {
      clearSession();
      return;
    }

    const refreshPromise = (async () => {
      try {
        const session = await api.refresh(storedRefreshToken);
        applySession(session);
      } catch (err) {
        clearSession();
        throw err;
      } finally {
        refreshPromiseRef.current = null;
      }
    })();

    refreshPromiseRef.current = refreshPromise;
    return refreshPromise;
  }, [applySession, clearSession]);

  useEffect(() => {
    const initAuth = async () => {
      const storedRefreshToken = getStoredRefreshToken();
      if (storedRefreshToken) {
        try {
          await refresh();
        } catch {
          // Refresh failed, logged out
        }
      }
      setIsLoading(false);
    };

    initAuth();
  }, [refresh]);

  const login = async (credentials: { email: string; password: string }) => {
    const session = await api.login(credentials);
    applySession(session);
  };

  const register = async (payload: { email: string; password: string; displayName?: string }) => {
    const session = await api.register(payload);
    applySession(session);
  };

  const signInWithGoogle = async () => {
    const returnTo = `${window.location.origin}/auth/callback/google`;
    const { authorizationUrl, state } = await api.getGoogleAuthUrl(returnTo);
    setStoredOAuthState(state);
    window.location.assign(authorizationUrl);
  };

  const exchangeGoogleCode = async (code: string, state: string) => {
    const storedState = getStoredOAuthState();
    if (!storedState || storedState !== state) {
      setStoredOAuthState(null);
      throw new Error('OAuth state mismatch. Please try signing in again.');
    }
    setStoredOAuthState(null);
    const session = await api.exchangeGoogleCode(code, state);
    applySession(session);
  };

  const logout = async () => {
    if (token) {
      try {
        await api.logout(token);
      } catch {
        // Best effort
      }
    }
    clearSession();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        login,
        register,
        signInWithGoogle,
        exchangeGoogleCode,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

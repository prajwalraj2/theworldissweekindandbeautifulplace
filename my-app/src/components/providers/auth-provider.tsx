'use client';

import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
const REFRESH_KEY = 'skb_refresh';

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  role: string;
  image: string | null;
}

type Status = 'loading' | 'authenticated' | 'unauthenticated';

interface AuthContextValue {
  user: AuthUser | null;
  status: Status;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string, name?: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  /** Authenticated fetch to the API; attaches the access token and retries once on 401. Returns `data`. */
  authFetch: <T = unknown>(path: string, init?: RequestInit) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function parse(res: Response) {
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message || `Request failed (${res.status})`);
  }
  return json.data;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const accessRef = useRef<string | null>(null);

  const storeTokens = (accessToken: string, refreshToken: string) => {
    accessRef.current = accessToken;
    localStorage.setItem(REFRESH_KEY, refreshToken);
  };
  const clearTokens = () => {
    accessRef.current = null;
    localStorage.removeItem(REFRESH_KEY);
  };

  // Exchange the stored refresh token for a new access token. Returns success.
  const refreshAccess = useCallback(async (): Promise<boolean> => {
    const refreshToken = localStorage.getItem(REFRESH_KEY);
    if (!refreshToken) return false;
    const res = await fetch(`${API}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.success) {
      storeTokens(json.data.accessToken, json.data.refreshToken);
      return true;
    }
    clearTokens();
    return false;
  }, []);

  const authFetch = useCallback(
    async <T,>(path: string, init?: RequestInit): Promise<T> => {
      const doFetch = () =>
        fetch(`${API}${path}`, {
          ...init,
          headers: {
            'Content-Type': 'application/json',
            ...(init?.headers || {}),
            ...(accessRef.current ? { Authorization: `Bearer ${accessRef.current}` } : {}),
          },
        });
      let res = await doFetch();
      if (res.status === 401 && (await refreshAccess())) {
        res = await doFetch();
      }
      return (await parse(res)) as T;
    },
    [refreshAccess],
  );

  const refreshUser = useCallback(async () => {
    try {
      const data = await authFetch<AuthUser>('/auth/me');
      setUser(data);
      setStatus('authenticated');
    } catch {
      clearTokens();
      setUser(null);
      setStatus('unauthenticated');
    }
  }, [authFetch]);

  // On mount: exchange refresh token → load user.
  useEffect(() => {
    (async () => {
      const ok = await refreshAccess();
      if (ok) await refreshUser();
      else setStatus('unauthenticated');
    })();
  }, [refreshAccess, refreshUser]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await parse(
      await fetch(`${API}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      }),
    );
    storeTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    setStatus('authenticated');
  }, []);

  const signup = useCallback(async (email: string, password: string, name?: string) => {
    const data = await parse(
      await fetch(`${API}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name }),
      }),
    );
    storeTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    setStatus('authenticated');
  }, []);

  const logout = useCallback(async () => {
    const refreshToken = localStorage.getItem(REFRESH_KEY);
    if (refreshToken) {
      await fetch(`${API}/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      }).catch(() => {});
    }
    clearTokens();
    setUser(null);
    setStatus('unauthenticated');
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, status, login, signup, logout, refreshUser, authFetch }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

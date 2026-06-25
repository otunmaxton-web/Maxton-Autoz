"use client";
/**
 * Client-side auth context.
 *  - Stores access + refresh tokens in localStorage ("Remember me") or
 *    sessionStorage (session-only) in bearer mode.
 *  - Auto-refreshes when an authed request returns 401.
 *  - Exposes user, isLoading, isAuthenticated, login, register, logout, refresh,
 *    changePassword, fetchAuthed.
 *
 * Server endpoints used (Netlify Functions, backed by Netlify Database):
 *  POST /api/auth/login, /api/auth/register, /api/auth/refresh, /api/auth/change-password
 *  GET  /api/auth/me
 */
import * as React from "react";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

export type PublicUser = {
  id: string;
  email: string;
  role: "user" | "admin";
  name: string;
  phone: string;
  must_change_password?: boolean;
  created_at: string;
};

export type RegisterPayload = {
  name?: string;
  first_name?: string;
  last_name?: string;
  email: string;
  password: string;
  phone: string;
};

export type AuthState = {
  user: PublicUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string, remember?: boolean) => Promise<{ ok: boolean; error?: string; user?: PublicUser }>;
  register: (payload: RegisterPayload, remember?: boolean) => Promise<{ ok: boolean; error?: string; user?: PublicUser }>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
  refresh: () => Promise<boolean>;
  fetchAuthed: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
};

const ACCESS_KEY = "maxton.access_token";
const REFRESH_KEY = "maxton.refresh_token";

const AuthCtx = createContext<AuthState | null>(null);

/** Read a key from whichever store currently holds it (local takes priority). */
function readStorage(key: string) {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key) ?? window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Is the session currently "remembered" (persisted to localStorage)? */
function isRemembered() {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(REFRESH_KEY) !== null;
  } catch {
    return true;
  }
}

/** Write (or clear when value is null) a key into the chosen store, clearing the other. */
function writeStorage(key: string, value: string | null, remember: boolean) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
    window.sessionStorage.removeItem(key);
    if (value !== null) {
      (remember ? window.localStorage : window.sessionStorage).setItem(key, value);
    }
  } catch {}
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  // Refresh in-flight dedupe.
  const refreshInFlight = useRef<Promise<boolean> | null>(null);

  const setTokens = useCallback((access: string | null, refresh: string | null, remember?: boolean) => {
    const persist = remember ?? isRemembered();
    writeStorage(ACCESS_KEY, access, persist);
    writeStorage(REFRESH_KEY, refresh, persist);
  }, []);

  const refresh = useCallback(async (): Promise<boolean> => {
    if (refreshInFlight.current) return refreshInFlight.current;
    const refreshToken = readStorage(REFRESH_KEY);
    if (!refreshToken) return false;
    const remember = isRemembered();
    const p = (async () => {
      try {
        const res = await fetch("/api/auth/refresh", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refresh_token: refreshToken }),
        });
        const data = await res.json().catch(() => ({} as Record<string, unknown>));
        if (!res.ok || !data.ok) {
          setTokens(null, null, remember);
          setUser(null);
          return false;
        }
        setTokens(String(data.access_token), String(data.refresh_token), remember);
        if (data.user) setUser(data.user as PublicUser);
        return true;
      } catch {
        setTokens(null, null, remember);
        setUser(null);
        return false;
      } finally {
        refreshInFlight.current = null;
      }
    })();
    refreshInFlight.current = p;
    return p;
  }, [setTokens]);

  const fetchAuthed = useCallback(
    async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const headers = new Headers(init.headers || {});
      const token = readStorage(ACCESS_KEY);
      if (token) headers.set("Authorization", `Bearer ${token}`);
      let res = await fetch(input, { ...init, headers });
      if (res.status === 401) {
        const ok = await refresh();
        if (ok) {
          const t2 = readStorage(ACCESS_KEY);
          const h2 = new Headers(init.headers || {});
          if (t2) h2.set("Authorization", `Bearer ${t2}`);
          res = await fetch(input, { ...init, headers: h2 });
        }
      }
      return res;
    },
    [refresh],
  );

  const loadMe = useCallback(async () => {
    const access = readStorage(ACCESS_KEY);
    if (!access) { setUser(null); setIsLoading(false); return; }
    try {
      const res = await fetchAuthed("/api/auth/me");
      const data = await res.json().catch(() => ({} as Record<string, unknown>));
      if (res.ok && data.ok && data.user) setUser(data.user as PublicUser);
      else setUser(null);
    } catch { setUser(null); }
    finally { setIsLoading(false); }
  }, [fetchAuthed]);

  useEffect(() => { loadMe(); }, [loadMe]);

  const login = useCallback(async (email: string, password: string, remember = true) => {
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({} as Record<string, unknown>));
      if (!res.ok || !data.ok) return { ok: false, error: String(data.error || "login_failed") };
      setTokens(String(data.access_token), String(data.refresh_token), remember);
      const u = data.user as PublicUser;
      setUser(u);
      return { ok: true, user: u };
    } catch {
      return { ok: false, error: "network_error" };
    }
  }, [setTokens]);

  const register = useCallback(async (payload: RegisterPayload, remember = true) => {
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({} as Record<string, unknown>));
      if (!res.ok || !data.ok) return { ok: false, error: String(data.error || "register_failed") };
      setTokens(String(data.access_token), String(data.refresh_token), remember);
      const u = data.user as PublicUser;
      setUser(u);
      return { ok: true, user: u };
    } catch {
      return { ok: false, error: "network_error" };
    }
  }, [setTokens]);

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    try {
      const res = await fetchAuthed("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
      });
      const data = await res.json().catch(() => ({} as Record<string, unknown>));
      if (!res.ok || !data.ok) return { ok: false, error: String(data.error || "change_failed") };
      // Server rotated tokens + cleared the must-change flag; sync local state.
      if (data.access_token && data.refresh_token) setTokens(String(data.access_token), String(data.refresh_token));
      if (data.user) setUser(data.user as PublicUser);
      return { ok: true };
    } catch {
      return { ok: false, error: "network_error" };
    }
  }, [fetchAuthed, setTokens]);

  const logout = useCallback(() => {
    setTokens(null, null);
    setUser(null);
  }, [setTokens]);

  const value = useMemo<AuthState>(() => ({
    user, isLoading,
    isAuthenticated: !!user,
    login, register, changePassword, logout, refresh, fetchAuthed,
  }), [user, isLoading, login, register, changePassword, logout, refresh, fetchAuthed]);

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(AuthCtx);
  if (!v) throw new Error("useAuth must be used inside <AuthProvider>");
  return v;
}

/** Map server error codes -> user-friendly messages. */
export function authErrorMessage(code: string) {
  switch (code) {
    case "invalid_credentials": return "Email or password is incorrect.";
    case "invalid_email": return "Please enter a valid email address.";
    case "invalid_phone": return "Please enter a valid phone number.";
    case "invalid_name": return "Please enter your full name.";
    case "password_too_weak": return "Password must be 8–72 characters.";
    case "password_required": return "Please enter your password.";
    case "password_mismatch": return "Passwords do not match.";
    case "password_unchanged": return "Your new password must be different from the current one.";
    case "email_in_use": return "That email is already registered. Try signing in.";
    case "rate_limited": return "Too many attempts. Please wait a few minutes and try again.";
    case "refresh_required":
    case "refresh_token_required":
    case "invalid_refresh":
    case "refresh_reused":
      return "Your session has expired. Please sign in again.";
    case "unauthenticated": return "Please sign in to continue.";
    case "forbidden": return "You don’t have permission to view this page.";
    case "network_error": return "Network error. Please check your connection and try again.";
    case "invalid_reset": return "This reset link is invalid or has expired. Request a new one.";
    case "email_required": return "Please enter your email.";
    case "reset_token_required": return "Reset link is missing. Request a new one.";
    case "service_misconfigured":
      return "The site isn’t fully configured yet. Please contact support — an authentication secret is missing on the server.";
    case "database_unavailable":
      return "Can’t reach the database. Most likely cause: MongoDB Atlas IP whitelist needs to allow Netlify (add 0.0.0.0/0 in Atlas → Network Access), or your cluster is paused. Please try again in a moment.";
    case "internal_error":
      return "An unexpected error occurred on our side. Please try again, and tell support if it persists.";
    default: return "Something went wrong. Please try again.";
  }
}

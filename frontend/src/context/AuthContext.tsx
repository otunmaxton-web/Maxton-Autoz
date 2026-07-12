/**
 * AuthContext \u2014 single source of truth for the mobile app's identity.
 *
 * As of 2026-Q2 unification, this client authenticates against the WEBSITE
 * backend (maxtonautoz.com Netlify Functions + Postgres) so the same user
 * sees the same data on web and mobile.
 *
 * The legacy FastAPI Google-session login is kept as a stub for back-compat
 * but no longer functional \u2014 if you want Google sign-in on mobile, wire it
 * through the website's auth flow.
 */
import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from "react";
import { Auth, Mechanics, clearTokens, getAccessToken, setTokens, type WebUser } from "@/src/services/website";
import { track, FirebaseEvents } from "@/src/analytics";

// We keep the legacy "customer" / "provider" role naming where mobile UI
// already branches on it. Map the website's "user/admin/mechanic" -> mobile shape.
type LocalRole = "customer" | "provider" | "admin";

type User = {
  user_id: string;
  email: string;
  name: string;
  role: LocalRole;
  phone?: string;
  picture?: string;
  online?: boolean;
  rating?: number;
  is_admin?: boolean;
  must_change_password?: boolean;
};

type AuthCtx = {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<User>;
  signUp: (data: { email: string; password: string; name: string; phone?: string; role: LocalRole }) => Promise<void>;
  signInGoogle: (sessionId: string, role: LocalRole) => Promise<User>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);
export const useAuth = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth must be used in AuthProvider");
  return c;
};

function mapWebUser(w: WebUser): User {
  // Website roles -> mobile roles. Admin gets its OWN role so the mobile UI
  // can route admins to the dedicated /admin-console route group instead of
  // the customer or provider surface.
  const role: LocalRole =
    w.role === "admin"   ? "admin"
  : w.role === "mechanic" ? "provider"
  : "customer";
  return {
    user_id: String(w.id),
    email: w.email,
    name: w.name,
    role,
    phone: w.phone,
    is_admin: w.role === "admin",
    must_change_password: w.must_change_password,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const bootstrap = useCallback(async () => {
    const access = await getAccessToken();
    if (access) {
      try {
        const me = await Auth.me();
        setUser(mapWebUser(me));
      } catch {
        await clearTokens();
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => { bootstrap(); }, [bootstrap]);

  const signIn = async (email: string, password: string) => {
    const res = await Auth.login(email, password);
    await setTokens(res.access_token, res.refresh_token);
    const mapped = mapWebUser(res.user);
    setUser(mapped);
    track(FirebaseEvents.LOGIN, { method: "email", role: res.user.role });
    return mapped;
  };

  const signUp = async (data: { email: string; password: string; name: string; phone?: string; role: LocalRole }) => {
    const res = await Auth.register({
      name: data.name,
      email: data.email,
      password: data.password,
      phone: data.phone,
    });
    await setTokens(res.access_token, res.refresh_token);

    // If the user signed up as a Service Pro, immediately flip their role
    // to "mechanic" on the backend. This creates a pending professional row
    // so /app/index.tsx routes them into the (provider) tab group on the
    // very next screen -- NOT the customer home. We then re-fetch /me so
    // the local user state reflects the new role.
    if (data.role === "provider") {
      try {
        await Mechanics.register({});
        const me = await Auth.me();
        setUser(mapWebUser(me));
      } catch (err) {
        // If the promotion fails (e.g. network flake), still let them into
        // the customer surface -- they can retry from Profile -> Become a Pro.
        // eslint-disable-next-line no-console
        console.warn("[signUp] pro promotion failed, falling back to customer role", err);
        setUser(mapWebUser(res.user));
      }
    } else {
      setUser(mapWebUser(res.user));
    }
    track(FirebaseEvents.SIGNUP, { method: "email", role: data.role });
  };

  // Google sign-in is intentionally not implemented against the website yet.
  // Kept exported to satisfy callers; throws clearly so we never silently fail.
  const signInGoogle = async (_sessionId: string, _role: LocalRole): Promise<User> => {
    throw new Error("Google sign-in on mobile is temporarily disabled. Sign in with email/password.");
  };

  const signOut = async () => {
    await clearTokens();
    setUser(null);
  };

  const refresh = async () => {
    try {
      const me = await Auth.me();
      setUser(mapWebUser(me));
    } catch { /* swallow \u2014 caller can detect via user state */ }
  };

  return (
    <Ctx.Provider value={{ user, loading, signIn, signUp, signInGoogle, signOut, refresh }}>
      {children}
    </Ctx.Provider>
  );
}

import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from "react";
import { storage } from "@/src/utils/storage";
import { api, setToken } from "@/src/api";
import { track, FirebaseEvents } from "@/src/analytics";

type User = {
  user_id: string;
  email: string;
  name: string;
  role: "customer" | "provider";
  phone?: string;
  picture?: string;
  online?: boolean;
  rating?: number;
  is_admin?: boolean;
};

type AuthCtx = {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (data: { email: string; password: string; name: string; phone?: string; role: "customer" | "provider" }) => Promise<void>;
  signInGoogle: (sessionId: string, role: "customer" | "provider") => Promise<User>;
  signInBiometric: () => Promise<User>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);
export const useAuth = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth must be used in AuthProvider");
  return c;
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const bootstrap = useCallback(async () => {
    const token = await storage.secureGet("auth_token", "");
    if (token) {
      setToken(token as string);
      try {
        const res = await api.get("/auth/me-secure");
        setUser(res.data.user);
      } catch {
        await storage.secureRemove("auth_token");
        setToken("");
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => { bootstrap(); }, [bootstrap]);

  const signIn = async (email: string, password: string) => {
    const res = await api.post("/auth/login", { email, password });
    await storage.secureSet("auth_token", res.data.token);
    setToken(res.data.token);
    setUser(res.data.user);
    track(FirebaseEvents.LOGIN, { method: "email", role: res.data.user.role });
  };
  const signUp = async (data: any) => {
    const res = await api.post("/auth/register", data);
    await storage.secureSet("auth_token", res.data.token);
    setToken(res.data.token);
    setUser(res.data.user);
    track(FirebaseEvents.SIGNUP, { method: "email", role: res.data.user.role });
  };
  const signInGoogle = async (sessionId: string, role: "customer" | "provider") => {
    const res = await api.post("/auth/google/session", { session_id: sessionId, role });
    await storage.secureSet("auth_token", res.data.token);
    setToken(res.data.token);
    setUser(res.data.user);
    track(FirebaseEvents.LOGIN, { method: "google", role });
    return res.data.user as User;
  };
  const signInBiometric = async () => {
    // Lazy import so web doesn't try to bundle the native module
    const { biometricLogin } = await import("@/src/utils/biometric");
    const data = await biometricLogin();
    await storage.secureSet("auth_token", data.token);
    setToken(data.token);
    setUser(data.user);
    track(FirebaseEvents.LOGIN, { method: "biometric", role: data.user?.role });
    return data.user as User;
  };
  const signOut = async () => {
    await storage.secureRemove("auth_token");
    setToken("");
    setUser(null);
  };
  const refresh = async () => {
    try {
      const res = await api.get("/auth/me-secure");
      setUser(res.data.user);
    } catch {}
  };

  return (
    <Ctx.Provider value={{ user, loading, signIn, signUp, signInGoogle, signInBiometric, signOut, refresh }}>
      {children}
    </Ctx.Provider>
  );
}

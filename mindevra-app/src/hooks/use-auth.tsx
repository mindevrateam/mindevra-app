import { createContext, useContext, useState, useCallback, useEffect } from "react";
import type { ReactNode } from "react";
import { supabase } from "@/lib/supabase";

/** All EVRA localStorage prefixes — cleared on logout to prevent cross-user bleed */
const EVRA_LS_PREFIXES = ["evra_state_", "evra_score_", "evra_last_checkin_", "evra_history_", "evra_checkin_", "evra_selfcare_"];

interface AuthContextValue {
  isAuthenticated: boolean;
  email: string | null;
  userId: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [email, setEmail] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Listen for Supabase auth state changes
  useEffect(() => {
    // Check current session on mount
    supabase.auth.getSession().then(({ data: { session } }) => {
      setIsAuthenticated(!!session);
      setEmail(session?.user?.email ?? null);
      setUserId(session?.user?.id ?? null);
      setIsLoading(false);
    });

    // Subscribe to future auth changes (login, logout, token refresh)
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsAuthenticated(!!session);
      setEmail(session?.user?.email ?? null);
      setUserId(session?.user?.id ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
  }, []);

  const signup = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signUp({ email, password });
    if (error) throw new Error(error.message);
  }, []);

  const logout = useCallback(async () => {
    // Clear all user-scoped EVRA localStorage to prevent cross-user data bleed
    try {
      const keys = Object.keys(localStorage);
      for (const key of keys) {
        if (EVRA_LS_PREFIXES.some(prefix => key.startsWith(prefix))) {
          localStorage.removeItem(key);
        }
      }
    } catch { /* noop */ }
    await supabase.auth.signOut();
  }, []);

  return (
    <AuthContext.Provider
      value={{ isAuthenticated, email, userId, isLoading, login, signup, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be inside AuthProvider");
  return ctx;
}

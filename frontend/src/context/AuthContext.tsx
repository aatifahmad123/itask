import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { authApi } from "../api";
import { TOKEN_KEY } from "../api/client";
import type { User } from "../types";

interface AuthState {
  user: User | null;
  loading: boolean; // true while restoring the session on page load
  sessionMessage: string | null; // e.g. "Session expired" shown on the login page
  login: (email: string, password: string) => Promise<User>;
  logout: (message?: string) => void;
  /** Replace the logged-in user after a profile change (e.g. new photo). */
  setCurrentUser: (user: User) => void;
  clearSessionMessage: () => void;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionMessage, setSessionMessage] = useState<string | null>(null);

  const logout = useCallback((message?: string) => {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
    setSessionMessage(message ?? null);
  }, []);

  // Restore session from a stored token.
  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) {
      setLoading(false);
      return;
    }
    authApi
      .me()
      .then(setUser)
      .catch(() => localStorage.removeItem(TOKEN_KEY))
      .finally(() => setLoading(false));
  }, []);

  // Any 401 from the API (expired/invalid token) logs the user out.
  useEffect(() => {
    const handler = (e: Event) => {
      if (localStorage.getItem(TOKEN_KEY)) {
        logout((e as CustomEvent<string>).detail || "Your session has expired. Please log in again.");
      }
    };
    window.addEventListener("itask:unauthorized", handler);
    return () => window.removeEventListener("itask:unauthorized", handler);
  }, [logout]);

  const login = useCallback(async (email: string, password: string) => {
    const { access_token, user } = await authApi.login(email, password);
    localStorage.setItem(TOKEN_KEY, access_token);
    setUser(user);
    setSessionMessage(null);
    return user;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        sessionMessage,
        login,
        logout,
        setCurrentUser: setUser,
        clearSessionMessage: () => setSessionMessage(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

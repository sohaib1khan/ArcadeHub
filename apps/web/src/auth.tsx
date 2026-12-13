import {
  sessionResponseSchema,
  setupStatusSchema,
  type PublicUser,
  type SessionResponse,
  type SetupStatus,
  type UserPrefs,
} from "@arcadehub/shared";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api, ApiRequestError } from "./api";
import { applyPrefsToDocument } from "./theme";

type AuthState = {
  loading: boolean;
  setup: SetupStatus | null;
  user: PublicUser | null;
  csrfToken: string | null;
  refresh: () => Promise<void>;
  setSession: (session: SessionResponse | null) => void;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [setup, setSetup] = useState<SetupStatus | null>(null);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [csrfToken, setCsrfToken] = useState<string | null>(null);

  const setSession = useCallback((session: SessionResponse | null) => {
    if (!session) {
      setUser(null);
      setCsrfToken(null);
      applyPrefsToDocument(null);
      return;
    }
    setUser(session.user);
    setCsrfToken(session.csrfToken);
    applyPrefsToDocument(session.user.prefs);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const statusRaw = await api<unknown>("/api/setup/status");
      const status = setupStatusSchema.parse(statusRaw);
      setSetup(status);

      if (!status.setupComplete) {
        setSession(null);
        return;
      }

      try {
        const meRaw = await api<unknown>("/api/auth/me");
        const me = sessionResponseSchema.parse(meRaw);
        setSession(me);
      } catch (error) {
        if (error instanceof ApiRequestError && error.status === 401) {
          setSession(null);
        } else {
          throw error;
        }
      }
    } finally {
      setLoading(false);
    }
  }, [setSession]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    try {
      await api("/api/auth/logout", { method: "POST", csrfToken });
    } catch {
      // Still clear the local session if the server call fails.
    }
    setSession(null);
  }, [csrfToken, setSession]);

  const value = useMemo<AuthState>(
    () => ({
      loading,
      setup,
      user,
      csrfToken,
      refresh,
      setSession,
      logout,
    }),
    [loading, setup, user, csrfToken, refresh, setSession, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error("useAuth must be used inside AuthProvider.");
  }
  return value;
}

export function useOptionalPrefs(): UserPrefs | null {
  return useAuth().user?.prefs ?? null;
}

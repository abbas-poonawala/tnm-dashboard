
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import {
  clearStoredAuthentication,
  hasStoredAuthentication,
  loginWithBasicAuth,
  verifyStoredAuthentication,
} from "../services/api";

type AuthStatus = "checking" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  status: AuthStatus;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("checking");

  const logout = useCallback(() => {
    clearStoredAuthentication();
    setStatus("unauthenticated");
  }, []);

  const login = useCallback(
    async (username: string, password: string) => {
      await loginWithBasicAuth(username, password);
      setStatus("authenticated");
    },
    []
  );

  useEffect(() => {
    let active = true;

    const handleUnauthorized = () => {
      clearStoredAuthentication();
      setStatus("unauthenticated");
    };

    window.addEventListener("tnm:unauthorized", handleUnauthorized);

    if (!hasStoredAuthentication()) {
      setStatus("unauthenticated");
    } else {
      verifyStoredAuthentication()
        .then(() => {
          if (active) setStatus("authenticated");
        })
        .catch(() => {
          if (active) {
            clearStoredAuthentication();
            setStatus("unauthenticated");
          }
        });
    }

    return () => {
      active = false;
      window.removeEventListener("tnm:unauthorized", handleUnauthorized);
    };
  }, []);

  return (
    <AuthContext.Provider value={{ status, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider.");
  }

  return context;
}

import { createContext, useCallback, useEffect, useMemo, useState } from "react";
import * as authService from "../services/authService";
import { getTokenExpiry, isTokenExpired } from "../services/tokenExpiry";

const AuthContext = createContext(null);
const TOKEN_KEY = "cloudops.accessToken";

function readStoredToken() {
  return window.sessionStorage.getItem(TOKEN_KEY);
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(readStoredToken);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(readStoredToken()));
  const [sessionMessage, setSessionMessage] = useState("");

  const clearSession = useCallback((message = "") => {
    window.sessionStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    setLoading(false);
    setSessionMessage(message);
  }, []);

  const saveSession = useCallback((session) => {
    window.sessionStorage.setItem(TOKEN_KEY, session.token);
    setToken(session.token);
    setUser(session.user);
    setLoading(false);
    setSessionMessage("");
  }, []);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      setUser(null);
      return undefined;
    }

    let active = true;
    authService
      .getCurrentUser()
      .then((currentUser) => {
        if (active) {
          setUser(currentUser);
          setLoading(false);
        }
      })
      .catch((error) => {
        if (!active) {
          return;
        }
        if (error.status === 401) {
          clearSession("Your session expired. Please sign in again.");
        } else {
          setLoading(false);
          setSessionMessage("Unable to verify your session. Check your connection and sign in again.");
        }
      });

    return () => {
      active = false;
    };
  }, [token, clearSession]);

  useEffect(() => {
    if (!token) {
      return undefined;
    }

    const expiresAt = getTokenExpiry(token);
    if (isTokenExpired(token)) {
      clearSession("Your session expired. Please sign in again.");
      return undefined;
    }

    let timeoutId;
    const expireIfNeeded = () => {
      if (isTokenExpired(token)) {
        clearSession("Your session expired. Please sign in again.");
      }
    };
    const scheduleExpiryCheck = () => {
      const remaining = expiresAt - Date.now();
      if (remaining <= 0) {
        clearSession("Your session expired. Please sign in again.");
      } else {
        timeoutId = window.setTimeout(
          scheduleExpiryCheck,
          Math.min(remaining, 2_147_483_647),
        );
      }
    };
    scheduleExpiryCheck();
    window.addEventListener("focus", expireIfNeeded);
    document.addEventListener("visibilitychange", expireIfNeeded);

    return () => {
      window.clearTimeout(timeoutId);
      window.removeEventListener("focus", expireIfNeeded);
      document.removeEventListener("visibilitychange", expireIfNeeded);
    };
  }, [token, clearSession]);

  useEffect(() => {
    const handleUnauthorized = () => {
      clearSession("Your session expired. Please sign in again.");
    };
    window.addEventListener("cloudops:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("cloudops:unauthorized", handleUnauthorized);
  }, [clearSession]);

  const login = useCallback(async (credentials) => {
    const session = await authService.login(credentials);
    saveSession(session);
    return session.user;
  }, [saveSession]);

  const register = useCallback(async (details) => {
    const session = await authService.register(details);
    saveSession(session);
    return session.user;
  }, [saveSession]);

  const logout = useCallback(() => clearSession(), [clearSession]);

  const value = useMemo(
    () => ({
      isAuthenticated: Boolean(token && user),
      loading,
      login,
      logout,
      register,
      sessionMessage,
      token,
      user,
    }),
    [token, user, loading, login, logout, register, sessionMessage],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export default AuthContext;

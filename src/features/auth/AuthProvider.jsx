import React, { useEffect, useRef, useState } from "react";
import { AuthContext } from "./useAuth.js";
import { authenticateAdmin, hasAdminPassword } from "./authService.js";
import { SESSION_KEY } from "./permissions.js";

export default function AuthProvider({ children }) {
  const attempt = useRef(0);
  const [role, setRole] = useState(() => {
    const saved = sessionStorage.getItem(SESSION_KEY);
    return saved === "admin" || saved === "guest" ? saved : null;
  });
  const [passwordConfigured, setPasswordConfigured] = useState(null);
  const [authError, setAuthError] = useState("");
  useEffect(() => {
    let cancelled = false;
    hasAdminPassword()
      .then((value) => {
        if (!cancelled) setPasswordConfigured(value);
      })
      .catch((error) => {
        if (!cancelled)
          setAuthError(
            `Не удалось открыть настройки авторизации: ${error.message}`,
          );
      });
    return () => {
      cancelled = true;
    };
  }, []);
  function saveRole(value) {
    sessionStorage.setItem(SESSION_KEY, value);
    setRole(value);
  }
  async function loginAsAdmin(password) {
    const currentAttempt = ++attempt.current;
    await authenticateAdmin(password);
    if (currentAttempt !== attempt.current) return;
    setPasswordConfigured(true);
    saveRole("admin");
  }
  function loginAsGuest() {
    attempt.current += 1;
    saveRole("guest");
  }
  function logout() {
    attempt.current += 1;
    sessionStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem("qa-manager-session");
    setRole(null);
  }
  const isAdmin = role === "admin";
  const isGuest = role === "guest";
  return (
    <AuthContext.Provider
      value={{
        role,
        isAuthenticated: isAdmin || isGuest,
        isAdmin,
        isGuest,
        canEdit: isAdmin,
        loginAsAdmin,
        loginAsGuest,
        logout,
        passwordConfigured,
        authError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

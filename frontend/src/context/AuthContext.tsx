"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  ApiUser,
  fetchCurrentUser as apiFetchCurrentUser,
  login as apiLogin,
  logout as apiLogout,
} from "@/lib/api";

interface AuthContextValue {
  user: ApiUser | null;
  loadingAuth: boolean;
  login: (email: string, password: string) => Promise<ApiUser>;
  logout: () => Promise<void>;
  refreshAuth: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ApiUser | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);

  const refreshAuth = useCallback(async () => {
    setLoadingAuth(true);
    try {
      const current = await apiFetchCurrentUser();
      setUser(current);
    } catch {
      setUser(null);
    } finally {
      setLoadingAuth(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  const login = async (email: string, password: string): Promise<ApiUser> => {
    const loggedIn = await apiLogin(email, password);
    setUser(loggedIn);
    return loggedIn;
  };

  const logout = async () => {
    await apiLogout();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loadingAuth, login, logout, refreshAuth }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

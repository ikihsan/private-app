"use client";

import { ConvexReactClient } from "convex/react";
import { ConvexProviderWithAuth } from "convex/react";
import { ReactNode, createContext, useContext, useEffect, useState, useCallback } from "react";

const convex = new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

// Auth context
interface User {
  _id: string;
  email: string;
  name: string;
  role: "admin" | "user" | "guest";
  avatarUrl?: string;
  signatureData?: string;
  signatureType?: "drawn" | "uploaded" | "text";
  handwrittenName?: string;
  theme?: "light" | "dark" | "system";
  accentColor?: string;
  emailNotifications?: boolean;
}

interface Session {
  isGuest: boolean;
  expiresAt: number;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isGuest: boolean;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  continueAsGuest: () => Promise<void>;
  refreshAuth: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

const TOKEN_KEY = "auth_token";

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshAuth = useCallback(async () => {
    const storedToken = localStorage.getItem(TOKEN_KEY);
    if (!storedToken) {
      setIsLoading(false);
      return;
    }

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_CONVEX_URL}/api/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          path: "auth:validateSession",
          args: { token: storedToken },
        }),
      });

      if (response.ok) {
        const data = await response.json();
        if (data.value) {
          setUser(data.value.user);
          setSession(data.value.session);
          setToken(storedToken);
        } else {
          localStorage.removeItem(TOKEN_KEY);
        }
      }
    } catch (error) {
      console.error("Auth refresh error:", error);
      localStorage.removeItem(TOKEN_KEY);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const login = async (email: string, password: string) => {
    const response = await fetch(`${process.env.NEXT_PUBLIC_CONVEX_URL}/api/mutation`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        path: "auth:login",
        args: { email, password },
      }),
    });

    if (!response.ok) {
      throw new Error("Invalid email or password");
    }

    const data = await response.json();
    if (data.value?.token) {
      localStorage.setItem(TOKEN_KEY, data.value.token);
      await refreshAuth();
    } else {
      throw new Error("Login failed");
    }
  };

  const logout = async () => {
    if (token) {
      try {
        await fetch(`${process.env.NEXT_PUBLIC_CONVEX_URL}/api/mutation`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            path: "auth:logout",
            args: { token },
          }),
        });
      } catch (error) {
        console.error("Logout error:", error);
      }
    }
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
    setSession(null);
    setToken(null);
  };

  const continueAsGuest = async () => {
    const response = await fetch(`${process.env.NEXT_PUBLIC_CONVEX_URL}/api/mutation`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        path: "auth:continueAsGuest",
        args: {},
      }),
    });

    if (!response.ok) {
      throw new Error("Failed to create guest session");
    }

    const data = await response.json();
    if (data.value?.token) {
      localStorage.setItem(TOKEN_KEY, data.value.token);
      await refreshAuth();
    } else {
      throw new Error("Guest login failed");
    }
  };

  const value: AuthContextType = {
    user,
    session,
    token,
    isLoading,
    isAuthenticated: !!user,
    isGuest: session?.isGuest ?? false,
    isAdmin: user?.role === "admin",
    login,
    logout,
    continueAsGuest,
    refreshAuth,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  return (
    <ConvexProviderWithAuth client={convex} useAuth={() => ({ 
      isLoading: false, 
      isAuthenticated: true,
      fetchAccessToken: async () => null
    })}>
      <AuthProvider>{children}</AuthProvider>
    </ConvexProviderWithAuth>
  );
}

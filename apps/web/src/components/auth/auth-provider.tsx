"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  clearAccessToken,
  onSessionExpired,
  readAccessToken,
  saveAccessToken,
} from "@/lib/api";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  marketplace?: boolean;
  reviewState?: string;
  workspaceId?: string;
  workspaceName?: string;
  workspaceSlug?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  ready: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => void;
}

interface LoginResponse {
  success: boolean;
  message?: string;
  accessToken?: string;
  user?: AuthUser;
}

interface CurrentUserResponse {
  success: boolean;
  user?: { id: string; role: string; workspaceId?: string; workspaceName?: string; workspaceSlug?: string };
}

const AuthContext = createContext<AuthContextValue | null>(null);
const API = process.env.NEXT_PUBLIC_API_URL;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [ready, setReady] = useState(false);

  const signOut = useCallback(() => {
    const token=readAccessToken();
    if(token&&API)void fetch(API+"/auth/logout",{method:"POST",keepalive:true,headers:{Authorization:"Bearer "+token}}).catch(()=>{});
    window.sessionStorage.removeItem("tenant-workspace.user");
    clearAccessToken();
    setUser(null);
    window.location.assign("/login");
  }, []);

  useEffect(() => onSessionExpired(signOut), [signOut]);

  useEffect(() => {
    async function restoreSession() {
      const token = readAccessToken();
      const savedUser = window.sessionStorage.getItem("tenant-workspace.user");

      if (!token || !savedUser || !API) {
        clearAccessToken();
        window.sessionStorage.removeItem("tenant-workspace.user");
        setReady(true);
        return;
      }

      try {
        const parsedUser = JSON.parse(savedUser) as AuthUser;
        const response = await fetch(`${API}/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        const result = await response.json() as CurrentUserResponse;

        if (
          !response.ok ||
          !result.success ||
          !result.user ||
          result.user.id !== parsedUser.id ||
          result.user.role !== parsedUser.role ||
          (parsedUser.workspaceId && result.user.workspaceId !== parsedUser.workspaceId)
        ) {
          clearAccessToken();
          window.sessionStorage.removeItem("tenant-workspace.user");
        } else {
          const refreshedUser = { ...parsedUser, ...result.user };
          window.sessionStorage.setItem("tenant-workspace.user", JSON.stringify(refreshedUser));
          setUser(refreshedUser);
        }
      } catch {
        clearAccessToken();
        window.sessionStorage.removeItem("tenant-workspace.user");
      } finally {
        setReady(true);
      }
    }

    void restoreSession();
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!API) throw new Error("Sign-in is unavailable. Contact your workspace administrator.");

    let response: Response;
    try {
      response = await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
    } catch {
      throw new Error("Can't connect to sign-in right now. Please try again shortly.");
    }

    let result: LoginResponse;
    try {
      result = await response.json() as LoginResponse;
    } catch {
      throw new Error("Sign-in is temporarily unavailable. Please try again shortly.");
    }

    if (!response.ok || !result.success || !result.accessToken || !result.user) {
      throw new Error(result.message || "Unable to sign in.");
    }

    if(process.env.NEXT_PUBLIC_LANDLORD==="true" && result.user.role!=="Landlord") throw new Error("Use a landlord account on this site.");
    saveAccessToken(result.accessToken);
    window.sessionStorage.setItem("tenant-workspace.user", JSON.stringify(result.user));
    setUser(result.user);
  }, []);

  const value = useMemo(
    () => ({ user, ready, signIn, signOut }),
    [user, ready, signIn, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider.");
  return value;
}

"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import {
  ApiError,
  fetchCurrentUser,
  login as apiLogin,
  logoutRemote,
  verifyLoginOtp as apiVerifyLoginOtp,
  type LoginOtpChallenge,
} from "@/lib/api";
import {
  canAccessEnvironment,
  clearAuth,
  endClientSession,
  getStoredAuth,
  hasAuthCookie,
  resumeClientSession,
  saveAuth,
  SESSION_GATE_TIMEOUT_MS,
} from "@/lib/auth";
import {
  isRejectedSessionStatus,
  onRejectedSession,
  resumeSession,
} from "@/lib/session";
import { clearSelectedSalesCompany } from "@/lib/sales-selected-company";
import { postLoginPath, areaPrefix, homePathForRole } from "@/lib/roles";
import {
  clearEnvironment,
  homePathForEnvironment,
  loadEnvironment,
  saveEnvironment,
  type AppEnvironment,
} from "@/lib/environment";
import { getMyCustomAccess } from "@/lib/custom-users-api";
import { canCustomUserAccessPath, firstAllowedPath } from "@/lib/custom-users";
import type { AuthUser } from "@/lib/types";

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  environment: AppEnvironment | null;
  login: (email: string, password: string) => Promise<LoginOtpChallenge | void>;
  verifyLoginOtp: (challengeId: string, code: string) => Promise<void>;
  logout: () => void;
  selectEnvironment: (env: AppEnvironment) => void;
  clearSelectedEnvironment: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [environment, setEnvironment] = useState<AppEnvironment | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    return onRejectedSession(() => {
      setUser(null);
      setEnvironment(null);
      endClientSession();
    });
  }, []);

  useEffect(() => {
    if (!loading) return;
    const timer = window.setTimeout(() => {
      clearAuth();
      setUser(null);
      setEnvironment(null);
      setLoading(false);
      endClientSession();
    }, SESSION_GATE_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [loading]);

  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      const stored = getStoredAuth();
      const env = loadEnvironment();
      if (!stored) {
        // Cookie without localStorage causes middleware ↔ layout redirect loops.
        clearAuth();
        if (!cancelled) {
          setUser(null);
          setEnvironment(null);
          setLoading(false);
        }
        // If a stale cookie is still visible, force a hard reauth escape.
        if (!cancelled && hasAuthCookie()) {
          endClientSession();
        }
        return;
      }
      if (!cancelled) {
        setUser(stored);
        setEnvironment(env);
        // The stored session is enough to enter the app. Profile refresh hits
        // the API and can take a long time when the database is slow.
        setLoading(false);
      }
      try {
        const fresh = await fetchCurrentUser();
        if (cancelled || !getStoredAuth()) return;
        resumeSession();
        resumeClientSession();
        let customAccess = stored.customAccess;
        try {
          customAccess = (await getMyCustomAccess()) ?? undefined;
        } catch {
          /* Keep the access already stored with this session. */
        }
        if (cancelled || !getStoredAuth()) return;
        const next = { ...fresh, customAccess };
        saveAuth(next, env);
        setUser(next);
      } catch (error) {
        if (error instanceof ApiError && isRejectedSessionStatus(error.status)) {
          if (!cancelled) {
            setUser(null);
            setEnvironment(null);
          }
          endClientSession();
          return;
        }
        // Keep the stored session if /user/me is unavailable (older API or outage).
        saveAuth(stored, env);
      }
    }
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  const finishSignIn = useCallback(
    async (signedIn: AuthUser) => {
      if (!signedIn?.token) {
        throw new Error("Sign-in failed");
      }
      resumeSession();
      resumeClientSession();
      clearEnvironment();
      clearSelectedSalesCompany();
      saveAuth(signedIn, null);
      let customAccess = signedIn.customAccess;
      try {
        customAccess = (await getMyCustomAccess()) ?? undefined;
      } catch {
        /* Sign-in still succeeds. Module limits refresh on the next load. */
      }
      const authUser = { ...signedIn, customAccess };
      saveAuth(authUser, null);
      setUser(authUser);
      setEnvironment(null);
      const home = postLoginPath(authUser);
      const next = new URLSearchParams(window.location.search).get("next");
      if (next && home !== "/select-environment") {
        const allowed = authUser.customAccess
          ? canCustomUserAccessPath(authUser.customAccess, next)
          : next.startsWith(areaPrefix(home));
        if (allowed) {
          router.replace(next);
          return;
        }
      }
      router.replace(home);
    },
    [router],
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const signedIn = await apiLogin(email, password);
      if ("otpRequired" in signedIn) {
        return signedIn;
      }
      await finishSignIn(signedIn);
    },
    [finishSignIn],
  );

  const verifyLoginOtp = useCallback(
    async (challengeId: string, code: string) => {
      const signedIn = await apiVerifyLoginOtp(challengeId, code);
      await finishSignIn(signedIn);
    },
    [finishSignIn],
  );

  const selectEnvironment = useCallback(
    (env: AppEnvironment) => {
      if (!user) return;
      if (!canAccessEnvironment(user, env)) {
        throw new Error(`No access to ${env.toUpperCase()}`);
      }
      saveEnvironment(env);
      saveAuth(user, env);
      setEnvironment(env);
      const dest = user.customAccess
        ? firstAllowedPath(user.customAccess, env)
        : homePathForEnvironment(env, user.role);
      if (!dest) {
        throw new Error(`No modules are enabled for ${env.toUpperCase()}`);
      }
      router.replace(dest);
    },
    [router, user],
  );

  const clearSelectedEnvironment = useCallback(() => {
    clearEnvironment();
    setEnvironment(null);
    if (user) saveAuth(user, null);
    router.replace("/select-environment");
  }, [router, user]);

  const logout = useCallback(() => {
    void logoutRemote();
    setUser(null);
    setEnvironment(null);
    endClientSession();
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      environment,
      login,
      verifyLoginOtp,
      logout,
      selectEnvironment,
      clearSelectedEnvironment,
    }),
    [
      user,
      loading,
      environment,
      login,
      verifyLoginOtp,
      logout,
      selectEnvironment,
      clearSelectedEnvironment,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

/** Keep for any imports that still expect role home helper. */
export { homePathForRole };

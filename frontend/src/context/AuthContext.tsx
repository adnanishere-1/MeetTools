
"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
} from "react";

import axios from "axios";
import { usePathname } from "next/navigation";
import API from "@/lib/api";
import { clearUserJobsCache } from "@/services/jobService";

export type UserRole = "user" | "admin";

export interface AuthUser {
  id?: string;
  _id?: string;
  name: string;
  email: string;
  role: UserRole;
  avatar?: string;
  credits?: number;
}

export interface UserConsents {
  termsAndPrivacyAccepted: boolean;
  analyticsConsent: boolean;
  marketingConsent: boolean;
}

export interface AuthResult {
  success: boolean;
  message?: string;
  data?: unknown;
}

interface AuthApiResponse {
  success?: boolean;
  message?: string;
  user?: AuthUser;
  data?: {
    user?: AuthUser;
  };
}

interface AuthContextType {
  user: AuthUser | null;
  isAuthenticated: boolean;
  loading: boolean;
  error: string | null;

  loginUser: (
    email: string,
    password: string
  ) => Promise<AuthResult>;

  signupUser: (
    fullName: string,
    email: string,
    password: string,
    consents: UserConsents
  ) => Promise<AuthResult>;

  verifyOtp: (
    email: string,
    otp: string
  ) => Promise<AuthResult>;

  resendOtp: (
    email: string
  ) => Promise<AuthResult>;

  logoutUser: () => Promise<void>;

  checkAuth: () => Promise<AuthUser | null>;

  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<
  AuthContextType | undefined
>(undefined);

const AUTH_SYNC_KEY = "meettools_auth_sync";

function notifyOtherTabsAboutAuthChange(): void {
  try {
    // Only a harmless change signal is stored. No token or user data is stored.
    window.localStorage.setItem(
      AUTH_SYNC_KEY,
      String(Date.now())
    );
  } catch (error) {
    console.warn(
      "Unable to sync authentication across tabs:",
      error
    );
  }
}

function getUserCacheIdentity(
  user: AuthUser | null
): string | null {
  if (!user) return null;

  return (
    user.id ||
    user._id ||
    user.email.trim().toLowerCase()
  );
}

function getErrorMessage(
  error: unknown,
  fallback: string
): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | {
          message?: string;
          error?: {
            message?: string;
          };
        }
      | undefined;

    return (
      data?.error?.message ||
      data?.message ||
      (error.response?.status === 401
        ? "Invalid email or password."
        : undefined) ||
      fallback
    );
  }

  if (error instanceof Error) {
    return error.message;
  }

  return fallback;
}

function extractUser(
  response: AuthApiResponse
): AuthUser | null {
  const candidate =
    response.user ??
    response.data?.user;

  if (
    !candidate ||
    typeof candidate !== "object" ||
    (candidate.role !== "user" &&
      candidate.role !== "admin")
  ) {
    return null;
  }

  return candidate;
}

function getDashboardPath(
  role: UserRole
): string {
  return role === "admin"
    ? "/admin/dashboard"
    : "/dashboard";
}

export function AuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();

  const [user, setUser] =
    useState<AuthUser | null>(null);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState<string | null>(null);

  const authUserRef =
    useRef<AuthUser | null>(null);

  const isAuthenticated =
    user !== null;

  const isAdminRoute =
    pathname === "/admin" ||
    pathname.startsWith("/admin/");

  // ==================================
  // Update authenticated user and
  // isolate user-specific cache
  // ==================================

  const setAuthenticatedUser =
    useCallback(
      (nextUser: AuthUser | null) => {
        const previousIdentity =
          getUserCacheIdentity(
            authUserRef.current
          );

        const nextIdentity =
          getUserCacheIdentity(nextUser);

        if (
          previousIdentity !== nextIdentity
        ) {
          clearUserJobsCache();
        }

        authUserRef.current = nextUser;
        setUser(nextUser);
      },
      []
    );

  // ==================================
  // Restore and verify session
  // ==================================

  const checkAuth =
    useCallback(async (): Promise<
      AuthUser | null
    > => {
      setLoading(true);

      try {
        const response =
          await API.get<AuthApiResponse>(
            "/users/me"
          );

        const currentUser =
          extractUser(response.data);

        setAuthenticatedUser(currentUser);
        setError(null);

        return currentUser;
      } catch (err: unknown) {
        // Clear the session only when the backend explicitly
        // confirms that the current session is unauthorized.
        if (
          axios.isAxiosError(err) &&
          err.response?.status === 401
        ) {
          clearUserJobsCache();
          setAuthenticatedUser(null);
          return null;
        }

        // Network errors, timeouts and server errors must not
        // incorrectly log out a user with an existing session.
        console.error(
          "Session verification failed:",
          getErrorMessage(
            err,
            "Unable to verify session"
          )
        );

        return null;
      } finally {
        setLoading(false);
      }
    }, [setAuthenticatedUser]);

  // ==================================
  // Initial session check
  // ==================================

  useEffect(() => {
    const path = window.location.pathname;

    const isPublicPage =
      path === "/" ||
      path === "/login" ||
      path === "/signup" ||
      path === "/verify-otp" ||
      path === "/tools" ||
      path.startsWith("/tools/");

    const timer = window.setTimeout(() => {
      if (isPublicPage) {
        setLoading(false);
      } else {
        void checkAuth();
      }
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [checkAuth]);

  // ==================================
  // Sync account changes across
  // tabs and Chrome windows
  // ==================================

  useEffect(() => {
    const handleStorageChange = (
      event: StorageEvent
    ) => {
      if (event.key === AUTH_SYNC_KEY) {
        // The cookie is shared by tabs on the same browser profile.
        // Re-read /users/me so every open tab reflects the active account.
        void checkAuth();
      }
    };

    window.addEventListener(
      "storage",
      handleStorageChange
    );

    return () => {
      window.removeEventListener(
        "storage",
        handleStorageChange
      );
    };
  }, [checkAuth]);

  // ==================================
  // ADMIN ROUTE PROTECTION
  // ==================================

  useEffect(() => {
    if (!isAdminRoute || loading) return;

    // Guest users cannot access admin pages.
    if (!user) {
      window.location.replace("/login");
      return;
    }

    // Normal users cannot access admin pages.
    if (user.role !== "admin") {
      window.location.replace("/dashboard");
    }
  }, [isAdminRoute, loading, user]);

  // ==================================
  // Login
  // ==================================

  const loginUser = async (
    email: string,
    password: string
  ): Promise<AuthResult> => {
    setLoading(true);
    setError(null);

    try {
      const response =
        await API.post<AuthApiResponse>(
          "/auth/login",
          {
            email: email.trim().toLowerCase(),
            password,
          }
        );

      if (response.data.success === false) {
        throw new Error(
          response.data.message ||
            "Login failed."
        );
      }

      const loggedInUser =
        extractUser(response.data);

      if (!loggedInUser) {
        throw new Error(
          "Login response did not include valid user data."
        );
      }

      setAuthenticatedUser(loggedInUser);

      // Clear jobs cache on successful login.
      clearUserJobsCache();

      // Notify other tabs/windows that the shared cookie changed.
      notifyOtherTabsAboutAuthChange();

      window.location.replace(
        getDashboardPath(loggedInUser.role)
      );

      return {
        success: true,
        message: response.data.message,
      };
    } catch (err: unknown) {
      const message = getErrorMessage(
        err,
        "Login failed. Please try again."
      );

      setError(message);

      // Do not clear an existing session when a login attempt fails.
      return {
        success: false,
        message,
      };
    } finally {
      setLoading(false);
    }
  };

  // ==================================
  // Signup
  // ==================================

  const signupUser = async (
    fullName: string,
    email: string,
    password: string,
    consents: UserConsents
  ): Promise<AuthResult> => {
    setLoading(true);
    setError(null);

    try {
      if (!consents.termsAndPrivacyAccepted) {
        throw new Error(
          "You must accept the Terms and Privacy Policy"
        );
      }

      const response =
        await API.post<AuthApiResponse>(
          "/auth/register",
          {
            name: fullName.trim(),
            email: email.trim().toLowerCase(),
            password,
            consents: {
              essentialCookies: true,
              termsAndPrivacyAccepted:
                consents.termsAndPrivacyAccepted,
              analyticsConsent:
                consents.analyticsConsent,
              marketingConsent:
                consents.marketingConsent,
            },
          }
        );

      if (response.data.success === false) {
        throw new Error(
          response.data.message ||
            "Registration failed."
        );
      }

      return {
        success: true,
        message: response.data.message,
        data: response.data,
      };
    } catch (err: unknown) {
      const message = getErrorMessage(
        err,
        "Registration failed."
      );

      setError(message);

      return {
        success: false,
        message,
      };
    } finally {
      setLoading(false);
    }
  };

  // ==================================
  // Verify OTP
  // ==================================

  const verifyOtp = async (
    email: string,
    otp: string
  ): Promise<AuthResult> => {
    setLoading(true);
    setError(null);

    try {
      const response =
        await API.post<AuthApiResponse>(
          "/auth/verify-otp",
          {
            email: email.trim().toLowerCase(),
            otp: otp.trim(),
          }
        );

      if (response.data.success === false) {
        throw new Error(
          response.data.message ||
            "OTP verification failed."
        );
      }

      const currentUser = await checkAuth();

      if (currentUser) {
        window.location.replace(
          getDashboardPath(currentUser.role)
        );
      } else {
        window.location.replace("/login");
      }

      return {
        success: true,
        message:
          response.data.message ||
          "Email verified successfully.",
      };
    } catch (err: unknown) {
      const message = getErrorMessage(
        err,
        "OTP verification failed."
      );

      setError(message);

      return {
        success: false,
        message,
      };
    } finally {
      setLoading(false);
    }
  };

  // ==================================
  // Resend OTP
  // ==================================

  const resendOtp = async (
    email: string
  ): Promise<AuthResult> => {
    setLoading(true);
    setError(null);

    try {
      const response = await API.post(
        "/auth/resend-otp",
        {
          email: email.trim().toLowerCase(),
        }
      );

      return {
        success: true,
        message:
          response.data?.message ||
          "OTP resent successfully.",
      };
    } catch (err: unknown) {
      const message = getErrorMessage(
        err,
        "Failed to resend OTP."
      );

      setError(message);

      return {
        success: false,
        message,
      };
    } finally {
      setLoading(false);
    }
  };

  // ==================================
  // Logout
  // ==================================

  const logoutUser =
    useCallback(async (): Promise<void> => {
      setLoading(true);
      setError(null);

      try {
        await API.post(
          "/auth/logout",
          {}
        );

        clearUserJobsCache();
        setAuthenticatedUser(null);

        // Notify other tabs/windows that the shared session ended.
        notifyOtherTabsAboutAuthChange();

        window.location.replace("/login");
      } catch (err: unknown) {
        const message = getErrorMessage(
          err,
          "Logout failed."
        );

        setError(message);

        console.error(
          "Logout failed:",
          message
        );
      } finally {
        setLoading(false);
      }
    }, [setAuthenticatedUser]);

  // ==================================
  // Refresh User
  // ==================================

  const refreshUser =
    useCallback(async (): Promise<void> => {
      await checkAuth();
    }, [checkAuth]);

  // ==================================
  // Prevent admin page content
  // from rendering before verification
  // ==================================

  const canRenderAdminRoute =
    !isAdminRoute ||
    (!loading && user?.role === "admin");

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        loading,
        error,
        loginUser,
        signupUser,
        verifyOtp,
        resendOtp,
        logoutUser,
        checkAuth,
        refreshUser,
        logout: logoutUser,
      }}
    >
      {canRenderAdminRoute ? (
        children
      ) : (
        isAdminRoute && (
          <div className="min-h-screen flex items-center justify-center">
            <p>Verifying access...</p>
          </div>
        )
      )}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context =
    useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth must be used within an AuthProvider"
    );
  }

  return context;
}

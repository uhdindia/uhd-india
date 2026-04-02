"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { getSupabase } from "@/lib/supabase/client";
import type { User } from "@supabase/supabase-js";

// ---------- Types ----------

export type AuthRole = "admin" | "sales" | "designer" | "customer" | "anonymous" | "superadmin" | "employee";

export interface Customer {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  phoneNumber?: string;
  city?: string;
  createdAt: any;
  lastLogin: any;
}

// Normalized user that has both .id and .uid for backward compat
export interface NormalizedUser {
  id: string;
  uid: string; // alias for id
  email: string | null;
  displayName: string | null;
}

interface AuthState {
  user: NormalizedUser | null;
  role: AuthRole;
  customer: Customer | null;
  loading: boolean;
  error: string;
}

function toNormalizedUser(user: User): NormalizedUser {
  return {
    id: user.id,
    uid: user.id, // backward compat
    email: user.email ?? null,
    displayName: user.user_metadata?.full_name ?? user.email?.split("@")[0] ?? null,
  };
}

// ---------- Unified hook ----------

export function useAuth() {
  const [state, setState] = useState<AuthState>({
    user: null,
    role: "anonymous",
    customer: null,
    loading: true,
    error: "",
  });
  const resolvingRef = useRef(false);
  const mountedRef = useRef(true);

  const resolveUser = useCallback(async (authUser: User) => {
    if (resolvingRef.current) return;
    resolvingRef.current = true;
    const supabase = getSupabase();

    try {
      // Fix: removed spaces from .select() to prevent 406 Not Acceptable
      const { data: userData } = await supabase
        .from("users")
        .select("role,name,phone")
        .eq("id", authUser.id)
        .maybeSingle();

      const dbRole = userData?.role as string | undefined;
      const normalized = toNormalizedUser(authUser);

      // All known staff roles — mapped to the nearest AuthRole
      const STAFF_ROLE_MAP: Record<string, AuthRole> = {
        admin:           "admin",
        superadmin:      "superadmin",
        sales:           "sales",
        designer:        "designer",
        owner:           "admin",
        project_manager: "employee",
        site_supervisor: "employee",
        accountant:      "employee",
      };

      if (dbRole && dbRole in STAFF_ROLE_MAP) {
        if (mountedRef.current) {
          setState({
            user: normalized,
            role: STAFF_ROLE_MAP[dbRole],
            customer: null,
            loading: false,
            error: "",
          });
        }
        return;
      }

      if (!dbRole) {
        if (mountedRef.current) {
          setState({ user: normalized, role: "anonymous", customer: null, loading: false, error: "" });
        }
        return;
      }

      if (dbRole === "customer") {
        const now = new Date().toISOString();
        if (mountedRef.current) {
          setState({
            user: normalized,
            role: "customer",
            customer: {
              uid: authUser.id,
              email: authUser.email ?? "",
              displayName: userData?.name ?? authUser.email?.split("@")[0] ?? "",
              phoneNumber: userData?.phone,
              createdAt: now,
              lastLogin: now,
            },
            loading: false,
            error: "",
          });
        }
        return;
      }

      if (mountedRef.current) {
        setState({ user: normalized, role: "anonymous", customer: null, loading: false, error: "" });
      }
    } catch (err) {
      if (process.env.NODE_ENV === "development") console.error("Error resolving auth:", err);
      if (mountedRef.current) {
        setState((prev) => ({ ...prev, loading: false }));
      }
    } finally {
      resolvingRef.current = false;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const supabase = getSupabase();

    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        resolveUser(session.user);
      } else {
        if (mountedRef.current) {
          setState({ user: null, role: "anonymous", customer: null, loading: false, error: "" });
        }
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        resolveUser(session.user);
      } else {
        if (mountedRef.current) {
          setState({ user: null, role: "anonymous", customer: null, loading: false, error: "" });
        }
      }
    });

    return () => {
      mountedRef.current = false;
      subscription.unsubscribe();
    };
  }, [resolveUser]);

  // ---------- Actions ----------

  const loginTenant = useCallback(async (email: string, password: string): Promise<boolean> => {
    setState((prev) => ({ ...prev, error: "", loading: true }));
    const supabase = getSupabase();

    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;

      // Sync last_login and set httpOnly session cookie for middleware
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user.id) {
        void supabase
          .from("users")
          .update({ last_login: new Date().toISOString() })
          .eq("id", session.user.id);
      }
      if (session?.access_token) {
        void fetch("/api/auth/sync-cookie", {
          method: "POST",
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
      }

      return true;
    } catch (err: any) {
      if (process.env.NODE_ENV === "development") console.error("Login error:", err);
      setState((prev) => ({ ...prev, error: "Invalid email or password", loading: false }));
      return false;
    }
  }, []);

  const loginCustomer = useCallback(async (email: string, password: string) => {
    const supabase = getSupabase();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;

    if (data.user) {
      void supabase
        .from("users")
        .update({ last_login: new Date().toISOString() })
        .eq("id", data.user.id);
    }

    return { user: data.user, session: data.session };
  }, []);

  const signupCustomer = useCallback(
    async (email: string, password: string, displayName: string, mobile: string) => {
      const supabase = getSupabase();
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) throw error;

      const uid = data.user!.id;
      const now = new Date().toISOString();

      // Upsert into users table
      await supabase.from("users").upsert({
        id: uid,
        email,
        name: displayName,
        phone: mobile,
        role: "customer",
        last_login: now,
      });

      setState((prev) => ({
        ...prev,
        customer: { uid, email, displayName, phoneNumber: mobile, createdAt: now, lastLogin: now },
        role: "customer",
      }));

      return { user: data.user, session: data.session };
    },
    []
  );

  const loginWithGoogle = useCallback(async () => {
    const supabase = getSupabase();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: typeof window !== "undefined" ? window.location.origin : undefined },
    });
    if (error) throw error;
    return { user: null, url: data.url };
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    const supabase = getSupabase();
    const { error } = await supabase.auth.resetPasswordForEmail(email);
    if (error) throw error;
  }, []);

  const logout = useCallback(async () => {
    const supabase = getSupabase();
    // Clear httpOnly session cookie before signing out
    void fetch("/api/auth/logout", { method: "POST" });
    await supabase.auth.signOut();
    setState({ user: null, role: "anonymous", customer: null, loading: false, error: "" });
  }, []);

  return {
    user: state.user,
    role: state.role,
    customer: state.customer,
    loading: state.loading,
    error: state.error,
    isAuthenticated: !!state.user && state.role !== "anonymous",

    loginTenant,
    loginCustomer,
    signupCustomer,
    loginWithGoogle,
    resetPassword,
    logout,
    loginAdmin: loginTenant,
  };
}

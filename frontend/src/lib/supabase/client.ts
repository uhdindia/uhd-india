"use client";

import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyClient = ReturnType<typeof createClient<any>>;

// ─── Remember-me flag ────────────────────────────────────────────────────────
const REMEMBER_KEY = "sb_remember_me";

export function setRememberMe(value: boolean) {
  if (typeof window === "undefined") return;
  localStorage.setItem(REMEMBER_KEY, value ? "true" : "false");
  if (!value) {
    Object.keys(localStorage)
      .filter(k => k.startsWith("sb-"))
      .forEach(k => localStorage.removeItem(k));
  }
}

function isRemembered(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(REMEMBER_KEY) === "true";
}

// ─── Custom storage adapter ───────────────────────────────────────────────────
const tabStorage = {
  getItem(key: string): string | null {
    if (typeof window === "undefined") return null;
    const tabVal = sessionStorage.getItem(key);
    if (tabVal !== null) return tabVal;
    if (isRemembered()) return localStorage.getItem(key);
    return null;
  },
  setItem(key: string, value: string): void {
    if (typeof window === "undefined") return;
    sessionStorage.setItem(key, value);
    if (isRemembered()) {
      localStorage.setItem(key, value);
    } else {
      localStorage.removeItem(key);
    }
  },
  removeItem(key: string): void {
    if (typeof window === "undefined") return;
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
  },
};

// ─── Clear all auth storage ───────────────────────────────────────────────────
function clearAllAuthStorage() {
  if (typeof window === "undefined") return;
  localStorage.removeItem("employeeSession");
  sessionStorage.removeItem("employeeSession");
  ["localStorage", "sessionStorage"].forEach(store => {
    const s = window[store as "localStorage" | "sessionStorage"];
    Object.keys(s).filter(k => k.startsWith("sb-")).forEach(k => s.removeItem(k));
  });
}

// ─── Browser client (singleton) ───────────────────────────────────────────────
let browserClient: AnyClient | null = null;
export function getSupabase(): AnyClient {
  if (!browserClient) {
    browserClient = createClient<any>(url, anonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
        storage: tabStorage,
      },
    });
    browserClient.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") clearAllAuthStorage();
    });
  }
  return browserClient;
}

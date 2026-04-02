"use client";

import { useAuth } from "./useAuth";
import { COMPANY_ID, COMPANY_NAME, COMPANY_SLUG } from "@/lib/constants";

export interface Tenant {
  id: string;
  name: string;
  email: string;
  phone?: string;
  slug: string;
  status: "active";
  createdAt: string;
  subscription: "pro";
  settings?: Record<string, any>;
}

/**
 * Compatibility shim — delegates to unified useAuth.
 * Returns a synthetic single-company tenant so all dashboard consumers
 * continue to work without modification.
 */
export function useTenantAuth() {
  const auth = useAuth();

  // Only admin/sales/designer/superadmin can access the admin dashboard
  // "employee" role (supervisor, accountant, pm) must use the Employee tab instead
  const isStaff = !!auth.user && auth.role !== "customer" && auth.role !== "anonymous" && auth.role !== "employee";

  const tenant: Tenant | null = isStaff && auth.user
    ? {
        id: COMPANY_ID,
        name: COMPANY_NAME,
        email: auth.user.email ?? "",
        slug: COMPANY_SLUG,
        status: "active",
        createdAt: "",
        subscription: "pro",
      }
    : null;

  return {
    tenant,
    user: auth.user,
    loading: auth.loading,
    error: auth.error,
    login: auth.loginTenant,
    logout: auth.logout,
    isAuthenticated: isStaff && !!auth.user,
  };
}

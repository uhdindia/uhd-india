"use client";

import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase/client";
import { can as canCheck, PermissionAction } from "@/lib/permissions";
import { useAuth } from "./useAuth";

export type UserType = "owner" | "employee" | "superadmin" | null;

export interface CurrentUser {
  userType: UserType;
  tenantId: string | null;
  roles: string[];
  employeeId: string | null;
  user: ReturnType<typeof useAuth>["user"];
  loading: boolean;
  can: (action: PermissionAction) => boolean;
}

interface ResolvedUser {
  userType: UserType;
  tenantId: string | null;
  roles: string[];
  employeeId: string | null;
}

async function resolveUserFromDb(userId: string): Promise<ResolvedUser> {
  const supabase = getSupabase();

  const { data: userData } = await supabase
    .from("users")
    .select("role,tenant_id")
    .eq("id", userId)
    .maybeSingle();

  // No row in users table → treat as owner (single-tenant fallback, matches useAuth behaviour)
  if (!userData) return { userType: "owner", tenantId: null, roles: ["owner"], employeeId: null };

  if (userData.role === "superadmin") {
    return { userType: "superadmin", tenantId: null, roles: ["owner"], employeeId: null };
  }

  if (userData.role === "admin" || userData.role === "owner") {
    return { userType: "owner", tenantId: userData.tenant_id, roles: ["owner"], employeeId: null };
  }

  const tid = userData.tenant_id;
  if (tid) {
    const { data: emp } = await supabase
      .from("employees")
      .select("id,roles,role")
      .eq("auth_uid", userId)
      .eq("tenant_id", tid)
      .eq("is_active", true)
      .maybeSingle();

    if (emp) {
      return {
        userType: "employee",
        tenantId: tid,
        roles: emp.roles?.length ? emp.roles : [emp.role || "designer"],
        employeeId: emp.id,
      };
    }
  }

  return { userType: null, tenantId: tid || null, roles: [], employeeId: null };
}

export function useCurrentUser(): CurrentUser {
  const { user, loading: authLoading } = useAuth();

  const { data: resolved, isLoading } = useQuery<ResolvedUser>({
    queryKey: ["current-user", user?.id],
    queryFn: () => resolveUserFromDb(user!.id),
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000,
  });

  const userType = resolved?.userType ?? null;
  const roles = resolved?.roles ?? [];
  const tenantId = resolved?.tenantId ?? null;
  const employeeId = resolved?.employeeId ?? null;

  const can = useCallback(
    (action: PermissionAction) => {
      if (userType === "superadmin") return true;
      return canCheck(roles, action);
    },
    [roles, userType]
  );

  return {
    userType,
    tenantId,
    roles,
    employeeId,
    user,
    loading: authLoading || isLoading,
    can,
  };
}

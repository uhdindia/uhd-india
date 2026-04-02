"use client";

import { useQuery } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase/client";
import { useAuth } from "./useAuth";

export interface UserRoleData {
  uid: string;
  email: string;
  role: "admin" | "customer" | "superadmin";
  tenantId: string;
  name?: string;
  phone?: string;
}

export function useUserRole() {
  const { user, loading: authLoading } = useAuth();

  const { data: roleData = null, isLoading } = useQuery<UserRoleData | null>({
    queryKey: ["user-role", user?.id],
    queryFn: async () => {
      const { data } = await getSupabase()
        .from("users")
        .select("id,email,role,tenant_id,name,phone")
        .eq("id", user!.id)
        .single();
      if (!data) return null;
      return {
        uid: data.id,
        email: data.email,
        role: data.role,
        tenantId: data.tenant_id,
        name: data.name,
        phone: data.phone,
      };
    },
    enabled: !!user?.id,
  });

  return { user, roleData, loading: authLoading || isLoading };
}

"use client";

import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase/client";
import type { Tenant } from "./useCompanies";

export interface PendingApproval extends Tenant {}

export function usePendingApprovals() {
  const queryClient = useQueryClient();

  const { data: approvals = [], isLoading: loading } = useQuery({
    queryKey: ["pending-approvals"],
    queryFn: async () => {
      const { data } = await getSupabase()
        .from("tenants")
        .select("id,owner_uid,name,email,phone,store_id,status,created_at,subscription")
        .eq("status", "pending")
        .order("created_at", { ascending: false });
      return (data || []).map((r: any): PendingApproval => ({
        id: r.id,
        ownerId: r.owner_uid,
        name: r.name || "",
        email: r.email || "",
        phone: r.phone,
        slug: r.store_id || "",
        status: r.status || "pending",
        createdAt: r.created_at || "",
        subscription: r.subscription || "free",
      }));
    },
  });

  const invalidate = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["pending-approvals"] });
    queryClient.invalidateQueries({ queryKey: ["companies"] });
  }, [queryClient]);

  const handleApprove = useCallback(async (tenantId: string) => {
    await getSupabase()
      .from("tenants")
      .update({ status: "active", activated_at: new Date().toISOString() })
      .eq("id", tenantId);
    invalidate();
  }, [invalidate]);

  const handleReject = useCallback(async (tenantId: string) => {
    await getSupabase()
      .from("tenants")
      .update({ status: "rejected" })
      .eq("id", tenantId);
    invalidate();
  }, [invalidate]);

  return { approvals, loading, handleApprove, handleReject };
}

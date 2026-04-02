"use client";

import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase/client";
import { followUpsApi } from "@/lib/api/followUps";

export interface FollowUp {
  id: string;
  leadId: string;
  type: "call" | "email" | "meeting" | "site_visit" | "whatsapp";
  scheduledAt: any;
  completedAt?: any;
  status: "pending" | "completed" | "missed" | "rescheduled";
  notes?: string;
  outcome?: string;
  createdBy?: string;
}

function mapRow(row: Record<string, any>): FollowUp {
  return {
    id: row.id ?? "",
    leadId: row.lead_id ?? "",
    type: row.type ?? "call",
    scheduledAt: row.scheduled_at ?? null,
    completedAt: row.completed_at ?? undefined,
    status: row.status ?? "pending",
    notes: row.notes ?? undefined,
    outcome: row.outcome ?? undefined,
    createdBy: row.assigned_to ?? undefined,
  };
}

export function useFollowUps(tenantId?: string | null) {
  const queryClient = useQueryClient();
  const QK = ["follow-ups"] as const;

  const { data: followUps = [], isLoading: loading } = useQuery<FollowUp[]>({
    queryKey: QK,
    queryFn: async () => {
      const supabase = getSupabase();
      const { data, error } = await supabase
        .from("follow_ups")
        .select("*")
        .order("scheduled_at", { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? []).map(mapRow);
    },
  });

  const invalidate = useCallback(
    () => queryClient.invalidateQueries({ queryKey: QK }),
    [queryClient]
  );

  const todayFollowUps = useMemo(
    () =>
      followUps.filter((f) => {
        if (f.status !== "pending") return false;
        const now = new Date();
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const t = f.scheduledAt ? new Date(f.scheduledAt).getTime() : 0;
        return t >= todayStart && t < todayStart + 86_400_000;
      }),
    [followUps]
  );

  const overdueFollowUps = useMemo(
    () =>
      followUps.filter((f) => {
        if (f.status !== "pending") return false;
        const now = new Date();
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const t = f.scheduledAt ? new Date(f.scheduledAt).getTime() : 0;
        return t > 0 && t < todayStart;
      }),
    [followUps]
  );

  const addFollowUp = useCallback(
    async (data: Omit<FollowUp, "id">): Promise<string> => {
      try {
        const result = await followUpsApi.create(data);
        invalidate();
        return result.id ?? "";
      } catch (err) {
        if (process.env.NODE_ENV === "development") console.error("[useFollowUps] addFollowUp error:", err);
        return "";
      }
    },
    [invalidate]
  );

  const completeFollowUp = useCallback(
    async (followUpId: string, outcome: string): Promise<boolean> => {
      try {
        await followUpsApi.complete(followUpId, outcome);
        invalidate();
        return true;
      } catch (err) {
        if (process.env.NODE_ENV === "development") console.error("[useFollowUps] completeFollowUp error:", err);
        return false;
      }
    },
    [invalidate]
  );

  const rescheduleFollowUp = useCallback(
    async (followUpId: string, newDate: string | Date): Promise<boolean> => {
      try {
        const scheduledAt = typeof newDate === "string" ? newDate : newDate.toISOString();
        const original = followUps.find((f) => f.id === followUpId);
        if (!original) throw new Error("Follow-up not found. Please refresh and try again.");

        await followUpsApi.update(followUpId, { status: "rescheduled" } as any);
        await followUpsApi.create({
          leadId: original.leadId,
          type: original.type,
          scheduledAt,
          status: "pending",
          notes: original.notes,
          createdBy: original.createdBy,
        });

        invalidate();
        return true;
      } catch (err) {
        if (process.env.NODE_ENV === "development") console.error("[useFollowUps] rescheduleFollowUp error:", err);
        return false;
      }
    },
    [followUps, invalidate]
  );

  return {
    followUps,
    todayFollowUps,
    overdueFollowUps,
    loading,
    addFollowUp,
    completeFollowUp,
    rescheduleFollowUp,
  };
}

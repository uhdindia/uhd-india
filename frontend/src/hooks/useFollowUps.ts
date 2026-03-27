"use client";

import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Row mapper
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * useFollowUps
 * @param tenantId — kept for backward compatibility; ignored in single-company setup.
 */
export function useFollowUps(tenantId?: string | null) {
  const queryClient = useQueryClient();
  const supabase = getSupabase();
  const QK = ["follow-ups"] as const;

  // ---- Read ----------------------------------------------------------------

  const { data: followUps = [], isLoading: loading } = useQuery<FollowUp[]>({
    queryKey: QK,
    queryFn: async () => {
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

  // ---- Derived lists -------------------------------------------------------

  const now = useMemo(() => new Date(), []);
  const todayStart = useMemo(
    () => new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime(),
    [now]
  );
  const todayEnd = useMemo(() => todayStart + 86_400_000, [todayStart]);

  const todayFollowUps = useMemo(
    () =>
      followUps.filter((f) => {
        if (f.status !== "pending") return false;
        const t = f.scheduledAt ? new Date(f.scheduledAt).getTime() : 0;
        return t >= todayStart && t < todayEnd;
      }),
    [followUps, todayStart, todayEnd]
  );

  const overdueFollowUps = useMemo(
    () =>
      followUps.filter((f) => {
        if (f.status !== "pending") return false;
        const t = f.scheduledAt ? new Date(f.scheduledAt).getTime() : 0;
        return t > 0 && t < todayStart;
      }),
    [followUps, todayStart]
  );

  // ---- Write ---------------------------------------------------------------

  const addFollowUp = useCallback(
    async (data: Omit<FollowUp, "id">): Promise<string> => {
      try {
        // 1. Insert the follow-up row
        const { data: row, error } = await supabase
          .from("follow_ups")
          .insert({
            lead_id: data.leadId,
            type: data.type,
            scheduled_at: data.scheduledAt,
            status: data.status ?? "pending",
            notes: data.notes ?? null,
            assigned_to: data.createdBy ?? null,
          })
          .select("id")
          .single();

        if (error) throw new Error(error.message);

        // 2. Increment follow_up_count on the lead
        const { data: lead } = await supabase
          .from("leads")
          .select("follow_up_count")
          .eq("id", data.leadId)
          .single();

        await supabase
          .from("leads")
          .update({
            follow_up_count: (lead?.follow_up_count ?? 0) + 1,
            updated_at: new Date().toISOString(),
          })
          .eq("id", data.leadId);

        invalidate();
        return row?.id ?? "";
      } catch (err) {
        console.error("[useFollowUps] addFollowUp error:", err);
        return "";
      }
    },
    [supabase, invalidate]
  );

  const completeFollowUp = useCallback(
    async (followUpId: string, outcome: string): Promise<boolean> => {
      try {
        const { error } = await supabase
          .from("follow_ups")
          .update({
            status: "completed",
            completed_at: new Date().toISOString(),
            // Store outcome in notes field since there is no dedicated outcome column
            notes: outcome,
          })
          .eq("id", followUpId);

        if (error) throw new Error(error.message);
        invalidate();
        return true;
      } catch (err) {
        console.error("[useFollowUps] completeFollowUp error:", err);
        return false;
      }
    },
    [supabase, invalidate]
  );

  const rescheduleFollowUp = useCallback(
    async (followUpId: string, newDate: string | Date): Promise<boolean> => {
      try {
        const scheduledAt =
          typeof newDate === "string" ? newDate : newDate.toISOString();

        // 1. Mark original as rescheduled
        const { error: markError } = await supabase
          .from("follow_ups")
          .update({ status: "rescheduled" })
          .eq("id", followUpId);

        if (markError) throw new Error(markError.message);

        // 2. Find the original to carry forward its fields
        const original = followUps.find((f) => f.id === followUpId);

        if (original) {
          const { error: insertError } = await supabase
            .from("follow_ups")
            .insert({
              lead_id: original.leadId,
              type: original.type,
              scheduled_at: scheduledAt,
              status: "pending",
              notes: original.notes ?? null,
              assigned_to: original.createdBy ?? null,
            });

          if (insertError) throw new Error(insertError.message);
        }

        invalidate();
        return true;
      } catch (err) {
        console.error("[useFollowUps] rescheduleFollowUp error:", err);
        return false;
      }
    },
    [supabase, followUps, invalidate]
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

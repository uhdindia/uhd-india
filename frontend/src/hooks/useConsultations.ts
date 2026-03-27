"use client";

import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ConsultationRequest {
  id: string;
  clientName: string;
  phone?: string;
  email?: string;
  source: string;
  requirement: string;
  status: "new" | "contacted" | "closed";
  createdAt: any;
  assignedTo?: string;
}

// ---------------------------------------------------------------------------
// Row mapper  (Supabase snake_case → ConsultationRequest camelCase)
// ---------------------------------------------------------------------------

function mapRow(row: Record<string, any>): ConsultationRequest {
  // Supabase `status` defaults to "pending" — normalise it to "new"
  const rawStatus: string = row.status ?? "pending";
  const status: ConsultationRequest["status"] =
    rawStatus === "contacted" || rawStatus === "closed"
      ? rawStatus
      : "new";

  return {
    id: row.id ?? "",
    clientName: row.name ?? "",
    phone: row.phone ?? undefined,
    email: row.email ?? undefined,
    source: row.source ?? "",
    requirement: row.message ?? "",
    status,
    createdAt: row.created_at ?? null,
    assignedTo: row.assigned_to ?? undefined,
  };
}

// ---------------------------------------------------------------------------
// camelCase updates → Supabase snake_case row
// ---------------------------------------------------------------------------

function toRow(updates: Partial<ConsultationRequest>): Record<string, any> {
  const row: Record<string, any> = {};
  if (updates.clientName !== undefined) row.name = updates.clientName;
  if (updates.phone !== undefined) row.phone = updates.phone;
  if (updates.email !== undefined) row.email = updates.email;
  if (updates.source !== undefined) row.source = updates.source;
  if (updates.requirement !== undefined) row.message = updates.requirement;
  if (updates.status !== undefined) row.status = updates.status;
  if (updates.assignedTo !== undefined) row.assigned_to = updates.assignedTo;
  return row;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * useConsultations
 * @param tenantId — kept for backward compatibility; ignored in single-company setup.
 */
export function useConsultations(tenantId?: string | null) {
  const queryClient = useQueryClient();
  const supabase = getSupabase();
  const QK = ["consultations"] as const;

  // ---- Read ----------------------------------------------------------------

  const { data: requests = [], isLoading: loading } = useQuery<ConsultationRequest[]>({
    queryKey: QK,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("consultations")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw new Error(error.message);
      return (data ?? []).map(mapRow);
    },
  });

  const invalidate = useCallback(
    () => queryClient.invalidateQueries({ queryKey: QK }),
    [queryClient]
  );

  // ---- Derived stats -------------------------------------------------------

  const stats = useMemo(() => {
    const newCount = requests.filter((r) => r.status === "new").length;
    const contactedCount = requests.filter((r) => r.status === "contacted").length;
    const closedCount = requests.filter((r) => r.status === "closed").length;
    const total = requests.length;

    return {
      new: newCount,
      inProgress: contactedCount,
      conversionRate: total > 0 ? Math.round((closedCount / total) * 100) : 0,
    };
  }, [requests]);

  // ---- Write ---------------------------------------------------------------

  const updateRequest = useCallback(
    async (id: string, updates: Partial<ConsultationRequest>): Promise<boolean> => {
      try {
        const { error } = await supabase
          .from("consultations")
          .update(toRow(updates))
          .eq("id", id);

        if (error) throw new Error(error.message);
        invalidate();
        return true;
      } catch (err) {
        console.error("[useConsultations] updateRequest error:", err);
        return false;
      }
    },
    [supabase, invalidate]
  );

  const createConsultation = useCallback(
    async (
      data: Omit<ConsultationRequest, "id" | "createdAt">
    ): Promise<string | null> => {
      try {
        const { data: row, error } = await supabase
          .from("consultations")
          .insert({
            name: data.clientName,
            phone: data.phone ?? null,
            email: data.email ?? null,
            source: data.source,
            message: data.requirement,
            status: data.status ?? "new",
            assigned_to: data.assignedTo ?? null,
          })
          .select("id")
          .single();

        if (error) throw new Error(error.message);
        invalidate();
        return row?.id ?? null;
      } catch (err) {
        console.error("[useConsultations] createConsultation error:", err);
        return null;
      }
    },
    [supabase, invalidate]
  );

  const convertToLead = useCallback(
    async (requestId: string): Promise<string | null> => {
      try {
        // 1. Find the consultation in local state
        const request = requests.find((r) => r.id === requestId);
        if (!request) {
          console.error("[useConsultations] convertToLead: request not found", requestId);
          return null;
        }

        const now = new Date().toISOString();

        // 2. Insert into leads table
        const { data: leadRow, error: leadError } = await supabase
          .from("leads")
          .insert({
            name: request.clientName,
            email: request.email ?? "",
            phone: request.phone ?? "",
            source: "consultation",
            stage: "new",
            score: 0,
            total_amount: 0,
            follow_up_count: 0,
            created_at: now,
            updated_at: now,
          })
          .select("id")
          .single();

        if (leadError) throw new Error(leadError.message);

        const leadId: string = leadRow?.id ?? null;

        // 3. Mark the consultation as closed
        const { error: updateError } = await supabase
          .from("consultations")
          .update({ status: "closed" })
          .eq("id", requestId);

        if (updateError) throw new Error(updateError.message);

        invalidate();
        return leadId;
      } catch (err) {
        console.error("[useConsultations] convertToLead error:", err);
        return null;
      }
    },
    [supabase, requests, invalidate]
  );

  return { requests, stats, loading, updateRequest, createConsultation, convertToLead };
}

"use client";

import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase/client";
import { consultationsApi } from "@/lib/api/consultations";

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

function mapRow(row: Record<string, any>): ConsultationRequest {
  const rawStatus: string = row.status ?? "pending";
  const status: ConsultationRequest["status"] =
    rawStatus === "contacted" || rawStatus === "closed" ? rawStatus : "new";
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

export function useConsultations(tenantId?: string | null) {
  const queryClient = useQueryClient();
  const QK = ["consultations"] as const;

  const { data: requests = [], isLoading: loading } = useQuery<ConsultationRequest[]>({
    queryKey: QK,
    queryFn: async () => {
      const supabase = getSupabase();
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

  const updateRequest = useCallback(
    async (id: string, updates: Partial<ConsultationRequest>): Promise<boolean> => {
      try {
        await consultationsApi.update(id, updates);
        invalidate();
        return true;
      } catch (err) {
        if (process.env.NODE_ENV === "development") console.error("[useConsultations] updateRequest error:", err);
        return false;
      }
    },
    [invalidate]
  );

  const createConsultation = useCallback(
    async (data: Omit<ConsultationRequest, "id" | "createdAt">): Promise<string | null> => {
      try {
        const supabase = getSupabase();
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
        if (process.env.NODE_ENV === "development") console.error("[useConsultations] createConsultation error:", err);
        return null;
      }
    },
    [invalidate]
  );

  const convertToLead = useCallback(
    async (requestId: string): Promise<string | null> => {
      try {
        const result = await consultationsApi.convertToLead(requestId);
        invalidate();
        return result.leadId ?? null;
      } catch (err) {
        if (process.env.NODE_ENV === "development") console.error("[useConsultations] convertToLead error:", err);
        return null;
      }
    },
    [invalidate]
  );

  return { requests, stats, loading, updateRequest, createConsultation, convertToLead };
}

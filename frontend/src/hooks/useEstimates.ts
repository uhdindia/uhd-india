"use client";

import { useQuery } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase";

export interface Estimate {
  id: string;
  customerName: string;
  phoneNumber: string;
  email: string;
  type: string;
  amount: number;
  status: "pending" | "approved" | "contacted" | "rejected";
  createdAt: any;
  pdfLink?: string;
  tenantId: string;
}

export function useEstimates(tenantId: string | null) {
  const { data: estimates = [], isLoading: loading } = useQuery({
    queryKey: ["estimates", tenantId],
    queryFn: async () => {
      const { data } = await getSupabase()
        .from("estimates")
        .select("id,customer_info,project_summary,total_amount,status,created_at,pdf_url,assigned_to")
        .eq("tenant_id", tenantId!)
        .order("created_at", { ascending: false })
        .limit(200);
      return (data || []).map((r: any): Estimate => ({
        id: r.id,
        customerName: r.customer_info?.name ?? "",
        phoneNumber: r.customer_info?.phone ?? "",
        email: r.customer_info?.email ?? "",
        type: r.project_summary?.segment ?? "",
        amount: r.total_amount ?? 0,
        status: r.status || "pending",
        createdAt: r.created_at,
        pdfLink: r.pdf_url ?? undefined,
        tenantId: tenantId!,
      }));
    },
    enabled: !!tenantId,
  });

  return { estimates, loading };
}

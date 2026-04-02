"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase/client";

// Supabase migration: estimates in public.estimates table
// tenantId param kept for backward compat but ignored internally

export interface RecentOrder {
  id: string;
  estimateId: string;
  clientName?: string;
  clientPhone?: string;
  clientEmail?: string;
  carpetArea?: number;
  numberOfRooms?: number;
  rooms?: string[];
  selectedRooms?: string[];
  materialGrade?: string;
  finishType?: string;
  estimatedAmount?: number;
  status: "pending" | "approved" | "rejected" | "generated";
  createdAt: any;
  pdfUrl?: string;
}

export interface TenantDashboardStats {
  revenue: { total: number; thisMonth: number; lastMonth: number; growth: number };
  subscription: { plan: string; status: string };
  estimatesCount: number;
  ordersCount: number;
  pendingApprovalsCount: number;
  todayEstimatesCount: number;
  rejectedThisWeekCount: number;
  recentOrders: RecentOrder[];
  loading: boolean;
}

export function useTenantDashboard(tenantId?: string | null) {
  const { data: estimates = [], isLoading } = useQuery({
    queryKey: ["tenant-dashboard-estimates"],
    queryFn: async () => {
      const supabase = getSupabase();
      const { data } = await supabase
        .from("estimates")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);
      return (data ?? []).map((row: any) => ({
        id: row.id,
        status: row.status || "pending",
        totalAmount: row.total_amount,
        customerInfo: row.configuration?.customerInfo ?? null,
        carpetArea: row.carpet_area,
        bedrooms: row.bedroom_count,
        materialGrade: null,
        finishType: null,
        pdfUrl: null,
        createdAt: row.created_at,
      }));
    },
    staleTime: 60000,
  });

  const dashboardStats = useMemo<TenantDashboardStats>(() => {
    const allOrders: RecentOrder[] = estimates.map((row) => ({
      id: row.id,
      estimateId: row.id,
      clientName: row.customerInfo?.name ?? undefined,
      clientPhone: row.customerInfo?.phone ?? undefined,
      clientEmail: row.customerInfo?.email ?? undefined,
      carpetArea: row.carpetArea ?? undefined,
      numberOfRooms: row.bedrooms ?? undefined,
      materialGrade: row.materialGrade ?? undefined,
      finishType: row.finishType ?? undefined,
      estimatedAmount: row.totalAmount ?? undefined,
      status: (row.status as RecentOrder["status"]) || "pending",
      createdAt: row.createdAt,
      pdfUrl: row.pdfUrl ?? undefined,
    }));

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - now.getDay());
    startOfWeek.setHours(0, 0, 0, 0);

    return {
      revenue: { total: 0, thisMonth: 0, lastMonth: 0, growth: 0 },
      subscription: { plan: "active", status: "active" },
      estimatesCount: estimates.length,
      ordersCount: estimates.length,
      pendingApprovalsCount: allOrders.filter((o) => o.status === "pending").length,
      todayEstimatesCount: allOrders.filter(
        (o) => o.createdAt && new Date(o.createdAt).getTime() >= startOfToday.getTime()
      ).length,
      rejectedThisWeekCount: allOrders.filter(
        (o) =>
          o.status === "rejected" &&
          o.createdAt &&
          new Date(o.createdAt).getTime() >= startOfWeek.getTime()
      ).length,
      recentOrders: allOrders.slice(0, 5),
      loading: false,
    };
  }, [estimates]);

  return { ...dashboardStats, loading: isLoading };
}

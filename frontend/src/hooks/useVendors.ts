"use client";

import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase/client";
import { vendorsApi } from "@/lib/api/vendors";

export interface Vendor {
  id: string;
  name: string;
  category: string;
  phone: string;
  email: string;
  status: string;
  notes?: string;
  gstNumber?: string;
  address?: string;
  creditDays?: number;
  totalBilled?: number;
  totalPaid?: number;
  createdAt?: string;
}

export type VendorInput = Omit<Vendor, "id" | "createdAt" | "totalBilled" | "totalPaid">;

function mapRow(row: Record<string, any>): Vendor {
  return {
    id: row.id ?? "",
    name: row.name ?? "",
    category: row.category ?? "",
    phone: row.phone ?? "",
    email: row.email ?? "",
    status: row.status ?? "active",
    notes: row.notes ?? undefined,
    gstNumber: row.gst_number ?? undefined,
    address: row.address ?? undefined,
    creditDays: row.credit_days ?? undefined,
    createdAt: row.created_at ?? undefined,
  };
}

export function useVendors(tenantId?: string | null) {
  const queryClient = useQueryClient();
  const QK = ["vendors"] as const;

  const { data: vendors = [], isLoading: loading } = useQuery<Vendor[]>({
    queryKey: QK,
    queryFn: async () => {
      const supabase = getSupabase();
      const { data, error } = await supabase
        .from("vendors")
        .select("*")
        .order("name", { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? []).map(mapRow);
    },
  });

  const invalidate = useCallback(
    () => queryClient.invalidateQueries({ queryKey: QK }),
    [queryClient]
  );

  const addVendor = useCallback(
    async (data: VendorInput): Promise<string | null> => {
      try {
        const result = await vendorsApi.create(data);
        invalidate();
        return result.id ?? null;
      } catch (err) {
        console.error("[useVendors] addVendor error:", err);
        return null;
      }
    },
    [invalidate]
  );

  const updateVendor = useCallback(
    async (id: string, updates: Partial<VendorInput>): Promise<boolean> => {
      try {
        await vendorsApi.update(id, updates);
        invalidate();
        return true;
      } catch (err) {
        console.error("[useVendors] updateVendor error:", err);
        return false;
      }
    },
    [invalidate]
  );

  const deleteVendor = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        await vendorsApi.delete(id);
        invalidate();
        return true;
      } catch (err) {
        console.error("[useVendors] deleteVendor error:", err);
        return false;
      }
    },
    [invalidate]
  );

  return { vendors, loading, addVendor, updateVendor, deleteVendor };
}

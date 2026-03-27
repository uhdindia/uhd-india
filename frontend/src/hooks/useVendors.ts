"use client";

import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Row mapper
// ---------------------------------------------------------------------------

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

function toRow(data: Partial<VendorInput>): Record<string, any> {
  const row: Record<string, any> = {};
  if (data.name !== undefined) row.name = data.name;
  if (data.category !== undefined) row.category = data.category;
  if (data.phone !== undefined) row.phone = data.phone;
  if (data.email !== undefined) row.email = data.email;
  if (data.status !== undefined) row.status = data.status;
  if (data.notes !== undefined) row.notes = data.notes;
  if (data.gstNumber !== undefined) row.gst_number = data.gstNumber;
  if (data.address !== undefined) row.address = data.address;
  if (data.creditDays !== undefined) row.credit_days = data.creditDays;
  return row;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * useVendors
 * @param tenantId — kept for backward compatibility; ignored in single-company setup.
 */
export function useVendors(tenantId?: string | null) {
  const queryClient = useQueryClient();
  const supabase = getSupabase();
  const QK = ["vendors"] as const;

  // ---- Read ----------------------------------------------------------------

  const { data: vendors = [], isLoading: loading } = useQuery<Vendor[]>({
    queryKey: QK,
    queryFn: async () => {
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

  // ---- Write ---------------------------------------------------------------

  const addVendor = useCallback(
    async (data: VendorInput): Promise<string | null> => {
      try {
        const { data: row, error } = await supabase
          .from("vendors")
          .insert(toRow(data))
          .select("id")
          .single();

        if (error) throw new Error(error.message);
        invalidate();
        return row?.id ?? null;
      } catch (err) {
        console.error("[useVendors] addVendor error:", err);
        return null;
      }
    },
    [supabase, invalidate]
  );

  const updateVendor = useCallback(
    async (id: string, updates: Partial<VendorInput>): Promise<boolean> => {
      try {
        const { error } = await supabase
          .from("vendors")
          .update(toRow(updates))
          .eq("id", id);

        if (error) throw new Error(error.message);
        invalidate();
        return true;
      } catch (err) {
        console.error("[useVendors] updateVendor error:", err);
        return false;
      }
    },
    [supabase, invalidate]
  );

  const deleteVendor = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        const { error } = await supabase
          .from("vendors")
          .delete()
          .eq("id", id);

        if (error) throw new Error(error.message);
        invalidate();
        return true;
      } catch (err) {
        console.error("[useVendors] deleteVendor error:", err);
        return false;
      }
    },
    [supabase, invalidate]
  );

  return { vendors, loading, addVendor, updateVendor, deleteVendor };
}

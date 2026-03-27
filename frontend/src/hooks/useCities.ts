"use client";

import { useState, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase";

export interface City {
  id: string;
  name: string;
  enabled: boolean;
  tier?: "Tier 1" | "Tier 2" | "Tier 3";
  createdAt?: any;
}

export function useCities(tenantId: string | null) {
  const [saving, setSaving] = useState(false);
  const queryClient = useQueryClient();
  const qk = ["cities", tenantId] as const;

  const { data: cities = [], isLoading: loading } = useQuery({
    queryKey: qk,
    queryFn: async () => {
      const { data } = await getSupabase()
        .from("cities")
        .select("id,name,is_enabled,tier,created_at")
        .eq("tenant_id", tenantId!)
        .order("name");
      return (data || []).map((r: any): City => ({
        id: r.id,
        name: r.name,
        enabled: r.is_enabled ?? true,
        tier: r.tier ?? undefined,
        createdAt: r.created_at,
      }));
    },
    enabled: !!tenantId,
  });

  const invalidate = useCallback(() => queryClient.invalidateQueries({ queryKey: qk }), [queryClient, qk]);

  const addCity = useCallback(async (name: string): Promise<boolean> => {
    if (!tenantId) return false;
    setSaving(true);
    try {
      const { error } = await getSupabase()
        .from("cities")
        .insert({ tenant_id: tenantId, name, is_enabled: true });
      if (error) throw error;
      invalidate();
      return true;
    } catch (error) {
      console.error("Error adding city:", error);
      return false;
    } finally {
      setSaving(false);
    }
  }, [tenantId, invalidate]);

  const updateCity = useCallback(async (id: string, updates: Partial<City>): Promise<boolean> => {
    if (!tenantId) return false;
    setSaving(true);
    try {
      const dbUpdates: Record<string, any> = {};
      if (updates.name !== undefined) dbUpdates.name = updates.name;
      if (updates.enabled !== undefined) dbUpdates.is_enabled = updates.enabled;
      if (updates.tier !== undefined) dbUpdates.tier = updates.tier;
      const { error } = await getSupabase().from("cities").update(dbUpdates).eq("id", id).eq("tenant_id", tenantId);
      if (error) throw error;
      invalidate();
      return true;
    } catch (error) {
      console.error("Error updating city:", error);
      return false;
    } finally {
      setSaving(false);
    }
  }, [tenantId, invalidate]);

  const deleteCity = useCallback(async (id: string): Promise<boolean> => {
    if (!tenantId) return false;
    setSaving(true);
    try {
      const { error } = await getSupabase().from("cities").delete().eq("id", id).eq("tenant_id", tenantId);
      if (error) throw error;
      invalidate();
      return true;
    } catch (error) {
      console.error("Error deleting city:", error);
      return false;
    } finally {
      setSaving(false);
    }
  }, [tenantId, invalidate]);

  const toggleCity = useCallback(async (id: string, currentStatus: boolean): Promise<boolean> => {
    return updateCity(id, { enabled: !currentStatus });
  }, [updateCity]);

  return { cities, loading, saving, addCity, updateCity, deleteCity, toggleCity };
}

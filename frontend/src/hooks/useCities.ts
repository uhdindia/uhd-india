"use client";

import { useState, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase/client";
import { citiesApi } from "@/lib/api/cities";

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
      await citiesApi.create(tenantId, name);
      invalidate();
      return true;
    } catch (error) {
      if (process.env.NODE_ENV === "development") console.error("Error adding city:", error);
      return false;
    } finally {
      setSaving(false);
    }
  }, [tenantId, invalidate]);

  const updateCity = useCallback(async (id: string, updates: Partial<City>): Promise<boolean> => {
    setSaving(true);
    try {
      await citiesApi.update(id, updates);
      invalidate();
      return true;
    } catch (error) {
      if (process.env.NODE_ENV === "development") console.error("Error updating city:", error);
      return false;
    } finally {
      setSaving(false);
    }
  }, [invalidate]);

  const deleteCity = useCallback(async (id: string): Promise<boolean> => {
    setSaving(true);
    try {
      await citiesApi.delete(id);
      invalidate();
      return true;
    } catch (error) {
      if (process.env.NODE_ENV === "development") console.error("Error deleting city:", error);
      return false;
    } finally {
      setSaving(false);
    }
  }, [invalidate]);

  const toggleCity = useCallback(async (id: string, currentStatus: boolean): Promise<boolean> => {
    return updateCity(id, { enabled: !currentStatus });
  }, [updateCity]);

  return { cities, loading, saving, addCity, updateCity, deleteCity, toggleCity };
}

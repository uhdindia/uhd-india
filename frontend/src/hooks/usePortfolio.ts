"use client";

import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface PortfolioItem {
  id: string;
  title: string;
  category: string;
  description: string;
  beforeImageUrl?: string;
  afterImageUrl?: string;
  imageStyle?: string;
  location?: string;
  completionDate?: string;
  showOnHomepage: boolean;
  sortOrder: number;
  createdAt?: string;
}

/** Backward-compat alias — consumers that imported `Project` still compile. */
export type Project = PortfolioItem;

// ---------------------------------------------------------------------------
// Row → PortfolioItem mapper
// ---------------------------------------------------------------------------

function mapRow(row: Record<string, any>): PortfolioItem {
  return {
    id: row.id ?? "",
    title: row.title ?? "",
    category: row.category ?? "",
    description: row.description ?? "",
    beforeImageUrl: row.before_image_url ?? undefined,
    afterImageUrl: row.after_image_url ?? undefined,
    imageStyle: row.image_style ?? undefined,
    location: row.location ?? undefined,
    completionDate: row.completion_date ?? undefined,
    showOnHomepage: row.show_on_homepage ?? false,
    sortOrder: row.sort_order ?? 0,
    createdAt: row.created_at ?? undefined,
  };
}

// ---------------------------------------------------------------------------
// PortfolioItem → Supabase row mapper (camelCase → snake_case)
// ---------------------------------------------------------------------------

function toRow(data: Partial<PortfolioItem>): Record<string, any> {
  const row: Record<string, any> = {};
  if (data.title !== undefined) row.title = data.title;
  if (data.category !== undefined) row.category = data.category;
  if (data.description !== undefined) row.description = data.description;
  if (data.beforeImageUrl !== undefined) row.before_image_url = data.beforeImageUrl;
  if (data.afterImageUrl !== undefined) row.after_image_url = data.afterImageUrl;
  if (data.imageStyle !== undefined) row.image_style = data.imageStyle;
  if (data.location !== undefined) row.location = data.location;
  if (data.showOnHomepage !== undefined) row.show_on_homepage = data.showOnHomepage;
  if (data.sortOrder !== undefined) row.sort_order = data.sortOrder;
  return row;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * usePortfolio
 * @param tenantId — kept for backward compatibility; ignored in single-company setup.
 */
export function usePortfolio(tenantId?: string | null) {
  const queryClient = useQueryClient();
  const supabase = getSupabase();
  const QK = ["portfolio"] as const;

  // ---- Read ----------------------------------------------------------------

  const { data: items = [], isLoading: loading } = useQuery<PortfolioItem[]>({
    queryKey: QK,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("portfolio")
        .select("*")
        .order("sort_order", { ascending: true });

      if (error) throw new Error(error.message);
      return (data ?? []).map(mapRow);
    },
  });

  /** Backward-compat alias */
  const projects = items;

  const invalidate = useCallback(
    () => queryClient.invalidateQueries({ queryKey: QK }),
    [queryClient]
  );

  // ---- Write ---------------------------------------------------------------

  const addItem = useCallback(
    async (data: Omit<PortfolioItem, "id" | "createdAt">): Promise<string | null> => {
      try {
        const { data: row, error } = await supabase
          .from("portfolio")
          .insert(toRow(data))
          .select("id")
          .single();

        if (error) throw new Error(error.message);
        invalidate();
        return row?.id ?? null;
      } catch (err) {
        console.error("[usePortfolio] addItem error:", err);
        return null;
      }
    },
    [supabase, invalidate]
  );

  const updateItem = useCallback(
    async (id: string, updates: Partial<PortfolioItem>): Promise<boolean> => {
      try {
        const { error } = await supabase
          .from("portfolio")
          .update(toRow(updates))
          .eq("id", id);

        if (error) throw new Error(error.message);
        invalidate();
        return true;
      } catch (err) {
        console.error("[usePortfolio] updateItem error:", err);
        return false;
      }
    },
    [supabase, invalidate]
  );

  const deleteItem = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        const { error } = await supabase
          .from("portfolio")
          .delete()
          .eq("id", id);

        if (error) throw new Error(error.message);
        invalidate();
        return true;
      } catch (err) {
        console.error("[usePortfolio] deleteItem error:", err);
        return false;
      }
    },
    [supabase, invalidate]
  );

  const updateShowOnHomepage = useCallback(
    async (id: string, show: boolean): Promise<boolean> => {
      return updateItem(id, { showOnHomepage: show });
    },
    [updateItem]
  );

  return {
    items,
    projects, // backward-compat alias
    loading,
    addItem,
    updateItem,
    deleteItem,
    updateShowOnHomepage,
  };
}

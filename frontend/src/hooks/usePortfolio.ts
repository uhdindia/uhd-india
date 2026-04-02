"use client";

import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase/client";
import { portfolioApi } from "@/lib/api/portfolio";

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
  youtubeUrl?: string;
  modelUrl?: string;
  createdAt?: string;
}

export type Project = PortfolioItem;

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
    youtubeUrl: row.youtube_url ?? undefined,
    modelUrl: row.model_url ?? undefined,
    createdAt: row.created_at ?? undefined,
  };
}

export function usePortfolio(tenantId?: string | null) {
  const queryClient = useQueryClient();
  const QK = ["portfolio"] as const;

  const { data: items = [], isLoading: loading } = useQuery<PortfolioItem[]>({
    queryKey: QK,
    queryFn: async () => {
      const supabase = getSupabase();
      const { data, error } = await supabase
        .from("portfolio")
        .select("*")
        .order("sort_order", { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? []).map(mapRow);
    },
  });

  const projects = items;

  const invalidate = useCallback(
    () => queryClient.invalidateQueries({ queryKey: QK }),
    [queryClient]
  );

  const addItem = useCallback(
    async (data: Omit<PortfolioItem, "id" | "createdAt">): Promise<string | null> => {
      try {
        const result = await portfolioApi.create(data);
        invalidate();
        return result.id ?? null;
      } catch (err) {
        console.error("[usePortfolio] addItem error:", err);
        return null;
      }
    },
    [invalidate]
  );

  const updateItem = useCallback(
    async (id: string, updates: Partial<PortfolioItem>): Promise<boolean> => {
      try {
        await portfolioApi.update(id, updates);
        invalidate();
        return true;
      } catch (err) {
        console.error("[usePortfolio] updateItem error:", err);
        return false;
      }
    },
    [invalidate]
  );

  const deleteItem = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        await portfolioApi.delete(id);
        invalidate();
        return true;
      } catch (err) {
        console.error("[usePortfolio] deleteItem error:", err);
        return false;
      }
    },
    [invalidate]
  );

  const updateShowOnHomepage = useCallback(
    async (id: string, show: boolean): Promise<boolean> => {
      return updateItem(id, { showOnHomepage: show });
    },
    [updateItem]
  );

  return { items, projects, loading, addItem, updateItem, deleteItem, updateShowOnHomepage };
}

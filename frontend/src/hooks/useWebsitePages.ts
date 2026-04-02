"use client";

import { useState, useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase/client";

// Supabase migration: custom_pages in public.custom_pages table
// tenantId param kept for backward compat but ignored internally

export interface PageSection {
  id: string;
  type: "text" | "image" | "gallery" | "cta";
  content: string;
  imageUrl?: string;
  imageUrls?: string[];
  buttonText?: string;
  buttonLink?: string;
  order: number;
}

export interface WebsitePage {
  id: string;
  slug: string;
  title: string;
  isPublished: boolean;
  order: number;
  sections: PageSection[];
  createdAt?: any;
  updatedAt?: any;
}

function mapRowToPage(row: any): WebsitePage {
  return {
    id: row.id,
    slug: row.slug ?? "",
    title: row.title ?? "",
    isPublished: row.is_published ?? false,
    order: row.sort_order ?? 0,
    sections: row.sections ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function useWebsitePages(tenantId?: string | null) {
  const queryClient = useQueryClient();
  const qk = ["website-pages"] as const;
  const [saving, setSaving] = useState(false);

  const { data: pages = [], isLoading: loading } = useQuery({
    queryKey: qk,
    queryFn: async () => {
      const supabase = getSupabase();
      const { data } = await supabase
        .from("custom_pages")
        .select("*")
        .order("sort_order");
      return (data ?? []).map(mapRowToPage);
    },
    staleTime: 30000,
  });

  const invalidate = useCallback(
    () => queryClient.invalidateQueries({ queryKey: qk }),
    [queryClient]
  );

  const createPage = async (title: string, slug: string): Promise<string | null> => {
    setSaving(true);
    try {
      const supabase = getSupabase();
      const { data, error } = await supabase
        .from("custom_pages")
        .insert({
          title,
          slug: slug.toLowerCase().replace(/\s+/g, "-"),
          is_published: false,
          sort_order: pages.length,
          sections: [],
        })
        .select("id")
        .single();
      if (error) throw error;
      invalidate();
      return data.id;
    } catch (error) {
      console.error("Error creating page:", error);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const updatePage = async (pageId: string, updates: Partial<WebsitePage>): Promise<boolean> => {
    setSaving(true);
    try {
      const supabase = getSupabase();
      const dbUpdates: Record<string, any> = {
        updated_at: new Date().toISOString(),
      };
      if (updates.title !== undefined) dbUpdates.title = updates.title;
      if (updates.slug !== undefined) dbUpdates.slug = updates.slug;
      if (updates.isPublished !== undefined) dbUpdates.is_published = updates.isPublished;
      if (updates.order !== undefined) dbUpdates.sort_order = updates.order;
      if (updates.sections !== undefined) dbUpdates.sections = updates.sections;
      const { error } = await supabase
        .from("custom_pages")
        .update(dbUpdates)
        .eq("id", pageId);
      if (error) throw error;
      invalidate();
      return true;
    } catch (error) {
      console.error("Error updating page:", error);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const deletePage = async (pageId: string): Promise<boolean> => {
    setSaving(true);
    try {
      const supabase = getSupabase();
      const { error } = await supabase
        .from("custom_pages")
        .delete()
        .eq("id", pageId);
      if (error) throw error;
      invalidate();
      return true;
    } catch (error) {
      console.error("Error deleting page:", error);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (pageId: string, isPublished: boolean): Promise<boolean> => {
    return updatePage(pageId, { isPublished });
  };

  const addSection = async (
    pageId: string,
    type: PageSection["type"],
    content: string = ""
  ): Promise<boolean> => {
    const page = pages.find((p) => p.id === pageId);
    if (!page) return false;
    const newSection: PageSection = {
      id: `section_${Date.now()}`,
      type,
      content,
      order: page.sections.length,
    };
    return updatePage(pageId, { sections: [...page.sections, newSection] });
  };

  const updateSection = async (
    pageId: string,
    sectionId: string,
    updates: Partial<PageSection>
  ): Promise<boolean> => {
    const page = pages.find((p) => p.id === pageId);
    if (!page) return false;
    const updatedSections = page.sections.map((s) =>
      s.id === sectionId ? { ...s, ...updates } : s
    );
    return updatePage(pageId, { sections: updatedSections });
  };

  const deleteSection = async (pageId: string, sectionId: string): Promise<boolean> => {
    const page = pages.find((p) => p.id === pageId);
    if (!page) return false;
    const updatedSections = page.sections.filter((s) => s.id !== sectionId);
    return updatePage(pageId, { sections: updatedSections });
  };

  const reorderPages = async (reorderedPages: WebsitePage[]): Promise<boolean> => {
    setSaving(true);
    try {
      const supabase = getSupabase();
      await Promise.all(
        reorderedPages.map((page, index) =>
          supabase
            .from("custom_pages")
            .update({ sort_order: index })
            .eq("id", page.id)
        )
      );
      invalidate();
      return true;
    } catch (error) {
      console.error("Error reordering pages:", error);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const uploadSectionImage = async (file: File, pageId: string): Promise<string | null> => {
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", "pages");
      const res = await fetch("/api/upload", { method: "POST", body: formData });
      if (!res.ok) throw new Error("Upload failed");
      const json = await res.json();
      return json.url ?? null;
    } catch (error) {
      console.error("Error uploading section image:", error);
      return null;
    }
  };

  const publishedPages = useMemo(() => pages.filter((p) => p.isPublished), [pages]);

  return {
    pages,
    publishedPages,
    loading,
    saving,
    createPage,
    updatePage,
    deletePage,
    togglePublish,
    addSection,
    updateSection,
    deleteSection,
    reorderPages,
    uploadSectionImage,
  };
}

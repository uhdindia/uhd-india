"use client";

import { useState, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase";
import { uploadImage as uploadToStorage } from "@/lib/storageHelpers";

export interface WebsiteConfig {
    brandName: string;
    headerTitle: string;
    phone: string;
    email: string;
    primaryColor: string;
    secondaryColor: string;
    logoUrl: string;
    faviconUrl: string;
    heroImageUrl: string;
    heroHeading: string;
    heroSubheading: string;
    footerText: string;
    accentColor?: string;
    buttonRadius?: number;
    backgroundColor?: string;
    fontStyle?: "modern" | "elegant" | "minimal";
    updatedAt?: any;
}

const defaultConfig: WebsiteConfig = {
    brandName: "",
    headerTitle: "",
    phone: "",
    email: "",
    primaryColor: "#ea580c",
    secondaryColor: "#1c1917",
    logoUrl: "",
    faviconUrl: "",
    heroImageUrl: "",
    heroHeading: "Design your dream home with perfection.",
    heroSubheading: "From modular kitchens to complete home renovations, we bring luxury and functionality together.",
    footerText: "Transforming spaces into dreams.",
    backgroundColor: "#ffffff",
};

const brandKeys: (keyof WebsiteConfig)[] = [
    "brandName", "headerTitle", "phone", "email",
    "logoUrl", "faviconUrl", "heroImageUrl",
    "heroHeading", "heroSubheading", "footerText",
];
const themeKeys: (keyof WebsiteConfig)[] = [
    "primaryColor", "secondaryColor", "accentColor",
    "buttonRadius", "backgroundColor", "fontStyle",
];

function rowToConfig(row: any): WebsiteConfig {
    if (!row) return defaultConfig;
    const brand = row.brand ?? {};
    const theme = row.theme ?? {};
    return {
        ...defaultConfig,
        brandName: brand.brandName ?? defaultConfig.brandName,
        headerTitle: brand.headerTitle ?? defaultConfig.headerTitle,
        phone: brand.phone ?? defaultConfig.phone,
        email: brand.email ?? defaultConfig.email,
        logoUrl: brand.logoUrl ?? defaultConfig.logoUrl,
        faviconUrl: brand.faviconUrl ?? defaultConfig.faviconUrl,
        heroImageUrl: brand.heroImageUrl ?? defaultConfig.heroImageUrl,
        heroHeading: brand.heroHeading ?? defaultConfig.heroHeading,
        heroSubheading: brand.heroSubheading ?? defaultConfig.heroSubheading,
        footerText: brand.footerText ?? defaultConfig.footerText,
        primaryColor: theme.primaryColor ?? defaultConfig.primaryColor,
        secondaryColor: theme.secondaryColor ?? defaultConfig.secondaryColor,
        accentColor: theme.accentColor ?? undefined,
        buttonRadius: theme.buttonRadius ?? undefined,
        backgroundColor: theme.backgroundColor ?? defaultConfig.backgroundColor,
        fontStyle: theme.fontStyle ?? undefined,
        updatedAt: row.updated_at ?? undefined,
    };
}

export function useWebsiteConfig(tenantId: string | null) {
    const queryClient = useQueryClient();
    const qk = ["website-config", tenantId] as const;
    const [saving, setSaving] = useState(false);

    const { data: config = defaultConfig, isLoading: loading } = useQuery<WebsiteConfig>({
        queryKey: qk,
        queryFn: async () => {
            const supabase = getSupabase();
            const { data, error } = await supabase
                .from("website_config")
                .select("brand, theme, updated_at")
                .eq("id", "main")
                .single();
            if (error && error.code !== "PGRST116") throw error;
            return rowToConfig(data);
        },
        enabled: !!tenantId,
    });

    const invalidate = useCallback(
        () => queryClient.invalidateQueries({ queryKey: qk }),
        [queryClient, qk]
    );

    const saveConfig = async (updates: Partial<WebsiteConfig>) => {
        if (!tenantId) return false;
        setSaving(true);
        try {
            const supabase = getSupabase();

            // Read current values
            const { data: current } = await supabase
                .from("website_config")
                .select("brand, theme")
                .eq("id", "main")
                .single();

            const brandUpdates: Record<string, any> = {};
            const themeUpdates: Record<string, any> = {};
            for (const [key, value] of Object.entries(updates)) {
                if (brandKeys.includes(key as keyof WebsiteConfig)) brandUpdates[key] = value;
                if (themeKeys.includes(key as keyof WebsiteConfig)) themeUpdates[key] = value;
            }

            const newBrand = { ...(current?.brand ?? {}), ...brandUpdates };
            const newTheme = { ...(current?.theme ?? {}), ...themeUpdates };

            const upsertData: any = { id: "main", updated_at: new Date().toISOString() };
            if (Object.keys(brandUpdates).length > 0) upsertData.brand = newBrand;
            if (Object.keys(themeUpdates).length > 0) upsertData.theme = newTheme;

            const { error } = await supabase.from("website_config").upsert(upsertData);
            if (error) throw error;

            invalidate();
            return true;
        } catch (error) {
            console.error("Error saving website config:", error);
            return false;
        } finally {
            setSaving(false);
        }
    };

    const uploadImage = async (file: File, type: "logo" | "hero"): Promise<string | null> => {
        if (!tenantId) return null;
        try {
            const url = await uploadToStorage(file, tenantId, "website");
            const field = type === "logo" ? "logoUrl" : "heroImageUrl";
            await saveConfig({ [field]: url });
            return url;
        } catch (error) {
            console.error("Error uploading image:", error);
            return null;
        }
    };

    return { config: config ?? defaultConfig, loading, saving, saveConfig, uploadImage };
}

// Public hook - for storefront (no auth required)
export function usePublicWebsiteConfig() {
    const qk = ["public-website-config"] as const;

    const { data: config = defaultConfig, isLoading: loading } = useQuery<WebsiteConfig>({
        queryKey: qk,
        queryFn: async () => {
            const supabase = getSupabase();
            const { data, error } = await supabase
                .from("website_config")
                .select("brand, theme, updated_at")
                .eq("id", "main")
                .single();
            if (error && error.code !== "PGRST116") throw error;
            return rowToConfig(data);
        },
        staleTime: 5 * 60 * 1000, // 5 minutes cache
    });

    return { config: config ?? defaultConfig, tenantId: "main", loading };
}

// Public hook - for storefront navigation (reads custom pages)
export function usePublicCustomPages() {
    const { data: customPages = [] } = useQuery<{ title: string; slug: string; order: number }[]>({
        queryKey: ["public-custom-pages"],
        queryFn: async () => {
            const supabase = getSupabase();
            const { data, error } = await supabase
                .from("custom_pages")
                .select("title, slug, sort_order")
                .eq("is_published", true)
                .order("sort_order", { ascending: true });
            if (error) throw error;
            return (data ?? []).map((row: any) => ({
                title: row.title ?? "",
                slug: row.slug ?? "",
                order: row.sort_order ?? 0,
            }));
        },
        staleTime: 5 * 60 * 1000,
    });

    return { customPages };
}

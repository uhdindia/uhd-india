"use client";

import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase/client";

export interface Tenant {
  id: string;
  ownerId?: string;
  name: string;
  email: string;
  phone?: string;
  slug?: string;
  status: string;
  createdAt: string;
  approvedAt?: string;
  subscription?: string;
  settings?: any;
}

export function useCompanies() {
  const [searchQuery, setSearchQuery] = useState("");

  const { data: companies = [], isLoading: loading } = useQuery({
    queryKey: ["companies"],
    queryFn: async () => {
      const { data } = await getSupabase()
        .from("tenants")
        .select("id,owner_uid,name,email,phone,store_id,status,created_at,subscription")
        .order("created_at", { ascending: false });
      return (data || []).map((r: any): Tenant => ({
        id: r.id,
        ownerId: r.owner_uid,
        name: r.name || "",
        email: r.email || "",
        phone: r.phone,
        slug: r.store_id || "",
        status: r.status || "pending",
        createdAt: r.created_at || "",
        subscription: r.subscription || "free",
      }));
    },
  });

  const filteredCompanies = useMemo(() => {
    if (!searchQuery.trim()) return companies;
    const q = searchQuery.toLowerCase();
    return companies.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.slug ?? "").toLowerCase().includes(q)
    );
  }, [searchQuery, companies]);

  return {
    companies: filteredCompanies,
    loading,
    searchQuery,
    setSearchQuery,
    totalCount: companies.length,
    filteredCount: filteredCompanies.length,
  };
}

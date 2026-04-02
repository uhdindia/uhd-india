"use client";

import { useQuery } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase/client";

export interface ActivityWithTime {
  id: string;
  type: string;
  description: string;
  tenantId?: string;
  tenantName?: string;
  createdAt: string;
  metadata?: any;
  relativeTime: string;
}

function formatRelativeTime(ts: string): string {
  if (!ts) return "Unknown";
  const diff = Date.now() - new Date(ts).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function useRecentActivity(maxItems: number = 10) {
  const { data: activities = [], isLoading: loading } = useQuery({
    queryKey: ["recent-activities", maxItems],
    queryFn: async () => {
      const { data } = await getSupabase()
        .from("activities")
        .select("id,type,description,tenant_id,created_at,metadata")
        .order("created_at", { ascending: false })
        .limit(maxItems);
      return (data || []).map((r: any): ActivityWithTime => ({
        id: r.id,
        type: r.type || "event",
        description: r.description || "",
        tenantId: r.tenant_id,
        createdAt: r.created_at,
        metadata: r.metadata,
        relativeTime: formatRelativeTime(r.created_at),
      }));
    },
    staleTime: 30_000,
  });

  return { activities, loading };
}

"use client";

import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase";
import { createProjectFromLead } from "@/lib/services/projectService";
import { calculateLeadScore, deriveTemperature, LeadScoringInput } from "@/lib/services/leadScoringService";
import { hasAnyRole } from "@/lib/permissions";

export interface Lead {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  phone: string;
  city?: string;
  stage: "new" | "contacted" | "qualified" | "proposal_sent" | "negotiation" | "won" | "lost";
  status?: "active" | "converted" | "closed";
  source: "website" | "consultation" | "referral" | "manual" | "import";
  score: number;
  temperature: "hot" | "warm" | "cold";
  estimatedValue: number;
  assignedTo?: string;
  customerId?: string | null;
  estimateId?: string;
  projectId?: string;
  nextFollowUp?: any;
  followUpCount: number;
  lastContactedAt?: any;
  lostReason?: string;
  notes?: string;
  createdAt: any;
  updatedAt?: any;
  timeline: Array<{
    action: string;
    summary: string;
    timestamp: any;
    actorId?: string;
  }>;
}

export interface LeadStats {
  total: number;
  new: number;
  contacted: number;
  qualified: number;
  proposal_sent: number;
  negotiation: number;
  won: number;
  lost: number;
  hotCount: number;
  warmCount: number;
  coldCount: number;
  totalValue: number;
  conversionRate: number;
}

// --- Stage Transition Map ---

export const VALID_TRANSITIONS: Record<string, string[]> = {
  new:           ["contacted", "lost"],
  contacted:     ["qualified", "lost"],
  qualified:     ["proposal_sent", "lost"],
  proposal_sent: ["negotiation", "lost"],
  negotiation:   ["won", "lost"],
  won:           [],
  lost:          ["new"],
};

export function isValidTransition(from: string, to: string): boolean {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

// --- Assignment Enforcement ---

export function canModifyLead(
  lead: Pick<Lead, "assignedTo">,
  currentUserId: string | null,
  userRoles: string[]
): boolean {
  if (hasAnyRole(userRoles, ["owner"])) return true;
  if (hasAnyRole(userRoles, ["sales"])) {
    return !lead.assignedTo || lead.assignedTo === currentUserId;
  }
  return false;
}

// --- Helper: compute temperature from score ---

function computeTemperature(score: number): "hot" | "warm" | "cold" {
  if (score >= 70) return "hot";
  if (score >= 40) return "warm";
  return "cold";
}

// --- Helper: map Supabase row to Lead ---

function mapRowToLead(row: any): Lead {
  const score = row.score ?? 0;
  return {
    id: row.id,
    tenantId: "",  // not needed in single-company setup
    name: row.name ?? "",
    email: row.email ?? "",
    phone: row.phone ?? "",
    city: row.city ?? undefined,
    stage: row.stage ?? "new",
    status: "active",
    source: row.source ?? "website",
    score,
    temperature: row.temperature || computeTemperature(score),
    estimatedValue: Number(row.total_amount) || 0,
    customerId: row.customer_id ?? null,
    assignedTo: row.assigned_to ?? undefined,
    estimateId: row.estimate_id ?? undefined,
    projectId: undefined,
    nextFollowUp: undefined,
    followUpCount: row.follow_up_count ?? 0,
    lastContactedAt: undefined,
    lostReason: undefined,
    notes: row.notes ?? undefined,
    createdAt: row.created_at ?? null,
    updatedAt: row.updated_at ?? undefined,
    timeline: Array.isArray(row.timeline)
      ? row.timeline.map((e: any) => ({
          action: e.action ?? "",
          summary: e.summary ?? "",
          timestamp: e.timestamp ?? null,
          actorId: e.actorId ?? undefined,
        }))
      : [],
  };
}

// --- Helper: compute stats from a leads array ---

function computeStats(mappedLeads: Lead[]): LeadStats {
  const total = mappedLeads.length;
  const wonCount = mappedLeads.filter((l) => l.stage === "won").length;
  return {
    total,
    new: mappedLeads.filter((l) => l.stage === "new").length,
    contacted: mappedLeads.filter((l) => l.stage === "contacted").length,
    qualified: mappedLeads.filter((l) => l.stage === "qualified").length,
    proposal_sent: mappedLeads.filter((l) => l.stage === "proposal_sent").length,
    negotiation: mappedLeads.filter((l) => l.stage === "negotiation").length,
    won: wonCount,
    lost: mappedLeads.filter((l) => l.stage === "lost").length,
    hotCount: mappedLeads.filter((l) => l.temperature === "hot").length,
    warmCount: mappedLeads.filter((l) => l.temperature === "warm").length,
    coldCount: mappedLeads.filter((l) => l.temperature === "cold").length,
    totalValue: mappedLeads.reduce((sum, l) => sum + (l.estimatedValue || 0), 0),
    conversionRate: total > 0 ? Math.round((wonCount / total) * 100) : 0,
  };
}

const EMPTY_STATS: LeadStats = {
  total: 0,
  new: 0,
  contacted: 0,
  qualified: 0,
  proposal_sent: 0,
  negotiation: 0,
  won: 0,
  lost: 0,
  hotCount: 0,
  warmCount: 0,
  coldCount: 0,
  totalValue: 0,
  conversionRate: 0,
};

export function useLeads(tenantId?: string | null) {
  const queryClient = useQueryClient();
  const qk = ["leads"] as const;

  const { data: leads = [], isLoading: loading } = useQuery<Lead[]>({
    queryKey: qk,
    queryFn: async () => {
      const supabase = getSupabase();
      const { data, error } = await supabase
        .from("leads")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw new Error(error.message);
      return (data ?? []).map(mapRowToLead);
    },
  });

  const invalidate = useCallback(
    () => queryClient.invalidateQueries({ queryKey: qk }),
    [queryClient]
  );

  // Derive stats from leads via useMemo
  const stats = useMemo<LeadStats>(() => {
    if (!leads || leads.length === 0) return EMPTY_STATS;
    return computeStats(leads);
  }, [leads]);

  // --- Score Recalculation Helper ---

  const recalculateScore = useCallback(async (lead: Lead) => {
    const supabase = getSupabase();
    const input: LeadScoringInput = {
      totalAmount: lead.estimatedValue,
      stage: lead.stage,
      source: lead.source,
      email: lead.email,
      followUpCount: lead.followUpCount,
      createdAt: lead.createdAt,
      lastContactedAt: lead.lastContactedAt,
    };
    const { score } = calculateLeadScore(input);
    await supabase
      .from("leads")
      .update({ score, updated_at: new Date().toISOString() })
      .eq("id", lead.id);
    invalidate();
  }, [invalidate]);

  const updateLead = useCallback(
    async (
      leadId: string,
      updates: Partial<Lead>,
      currentUserId?: string | null,
      userRoles?: string[]
    ) => {
      try {
        if (currentUserId !== undefined && userRoles) {
          const lead = leads.find((l) => l.id === leadId);
          if (lead && !canModifyLead(lead, currentUserId, userRoles)) return false;
        }
        const readOnlyFields = new Set(["id", "timeline", "tenantId"]);
        const dbUpdates: Record<string, any> = { updated_at: new Date().toISOString() };
        for (const [key, value] of Object.entries(updates)) {
          if (readOnlyFields.has(key)) continue;
          switch (key) {
            case "estimatedValue":  dbUpdates.total_amount = value;     break;
            case "assignedTo":      dbUpdates.assigned_to = value;      break;
            case "customerId":      dbUpdates.customer_id = value;      break;
            case "estimateId":      dbUpdates.estimate_id = value;      break;
            case "followUpCount":   dbUpdates.follow_up_count = value;  break;
            default:                dbUpdates[key] = value;             break;
          }
        }
        const supabase = getSupabase();
        const { error } = await supabase.from("leads").update(dbUpdates).eq("id", leadId);
        if (error) throw new Error(error.message);
        invalidate();
        return true;
      } catch (error) {
        console.error("Error updating lead:", error);
        return false;
      }
    },
    [leads, invalidate]
  );

  const addActivityLog = useCallback(
    async (
      leadId: string,
      action: "created" | "updated" | "deleted" | "status_changed" | "assigned" | "commented" | "uploaded" | "payment_recorded",
      summary: string,
      actorId?: string
    ) => {
      try {
        const supabase = getSupabase();
        const { data: existing, error: fetchError } = await supabase
          .from("leads")
          .select("timeline")
          .eq("id", leadId)
          .single();
        if (fetchError) throw new Error(fetchError.message);
        const currentTimeline: any[] = Array.isArray(existing?.timeline) ? existing.timeline : [];
        const newEntry = {
          action,
          summary,
          timestamp: new Date().toISOString(),
          actorId: actorId ?? null,
        };
        const { error } = await supabase
          .from("leads")
          .update({
            timeline: [...currentTimeline, newEntry],
            updated_at: new Date().toISOString(),
          })
          .eq("id", leadId);
        if (error) throw new Error(error.message);
        invalidate();
        return true;
      } catch (error) {
        console.error("Error adding activity log:", error);
        return false;
      }
    },
    [invalidate]
  );

  const assignLead = useCallback(
    async (leadId: string, userId: string) => {
      try {
        const supabase = getSupabase();
        const { error } = await supabase
          .from("leads")
          .update({ assigned_to: userId, updated_at: new Date().toISOString() })
          .eq("id", leadId);
        if (error) throw new Error(error.message);
        await addActivityLog(leadId, "assigned", `Lead assigned to user ${userId}`, undefined);
        const lead = leads.find((l) => l.id === leadId);
        if (lead) await recalculateScore({ ...lead, assignedTo: userId });
        invalidate();
        return true;
      } catch (error) {
        console.error("Error assigning lead:", error);
        return false;
      }
    },
    [leads, addActivityLog, recalculateScore, invalidate]
  );

  const changeStage = useCallback(
    async (
      leadId: string,
      newStage: string,
      note?: string,
      currentUserId?: string | null,
      userRoles?: string[],
      tenantMeta?: { email?: string; businessName?: string }
    ) => {
      const lead = leads.find((l) => l.id === leadId);
      if (!lead) return false;
      if (!isValidTransition(lead.stage, newStage)) return false;
      if (currentUserId !== undefined && userRoles) {
        if (!canModifyLead(lead, currentUserId, userRoles)) return false;
        if (newStage === "won" && !hasAnyRole(userRoles, ["owner", "project_manager"])) return false;
      }
      try {
        const supabase = getSupabase();
        const { data: existing, error: fetchError } = await supabase
          .from("leads")
          .select("timeline")
          .eq("id", leadId)
          .single();
        if (fetchError) throw new Error(fetchError.message);
        const currentTimeline: any[] = Array.isArray(existing?.timeline) ? existing.timeline : [];
        const logEntry = {
          action: "status_changed",
          summary: `Stage changed to ${newStage}${note ? `: ${note}` : ""}`,
          timestamp: new Date().toISOString(),
          actorId: currentUserId ?? null,
        };
        const dbUpdates: Record<string, any> = {
          stage: newStage,
          updated_at: new Date().toISOString(),
          timeline: [...currentTimeline, logEntry],
        };
        if (newStage === "contacted" || newStage === "qualified") {
          dbUpdates.last_contacted_at = new Date().toISOString();
        }
        if (newStage === "lost" && note) dbUpdates.lost_reason = note;
        const { error } = await supabase.from("leads").update(dbUpdates).eq("id", leadId);
        if (error) throw new Error(error.message);
        if (newStage === "won" && !lead.projectId) {
          try {
            await createProjectFromLead(lead, tenantId ?? "");
            fetch("/api/send-email", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                type: "lead_won",
                tenantId: tenantId ?? null,
                tenantEmail: tenantMeta?.email ?? null,
                tenantBusinessName: tenantMeta?.businessName ?? null,
                leadName: lead.name,
                clientEmail: lead.email || null,
                phone: lead.phone || null,
                estimatedValue: lead.estimatedValue || 0,
              }),
            }).catch((err) => console.error("Lead won notification failed:", err));
          } catch (err) {
            console.error("Error creating project from lead:", err);
          }
        }
        await recalculateScore({ ...lead, stage: newStage as Lead["stage"] });
        invalidate();
        return true;
      } catch (error) {
        console.error("Error changing stage:", error);
        return false;
      }
    },
    [tenantId, leads, recalculateScore, invalidate]
  );

  const createLead = useCallback(
    async (data: Omit<Lead, "id" | "createdAt" | "updatedAt" | "temperature" | "timeline">) => {
      try {
        const input: LeadScoringInput = {
          totalAmount: data.estimatedValue,
          stage: data.stage,
          source: data.source,
          email: data.email,
          followUpCount: data.followUpCount,
          createdAt: null,
          lastContactedAt: null,
        };
        const { score } = calculateLeadScore(input);
        const supabase = getSupabase();
        const now = new Date().toISOString();
        const { data: inserted, error } = await supabase
          .from("leads")
          .insert({
            name: data.name,
            email: data.email,
            phone: data.phone,
            city: data.city || null,
            stage: data.stage,
            source: data.source,
            score,
            total_amount: data.estimatedValue,
            estimate_id: data.estimateId || null,
            assigned_to: data.assignedTo || null,
            follow_up_count: data.followUpCount,
            notes: data.notes || null,
            timeline: [],
            created_at: now,
            updated_at: now,
          })
          .select("id")
          .single();
        if (error) throw new Error(error.message);
        invalidate();
        return inserted?.id ?? null;
      } catch (error) {
        console.error("Error creating lead:", error);
        return null;
      }
    },
    [invalidate]
  );

  return {
    leads,
    stats,
    loading,
    updateLead,
    addActivityLog,
    assignLead,
    changeStage,
    createLead,
    recalculateScore,
  };
}

// --- Standalone: bulk-classify all leads by budget thresholds ---

export async function classifyLeadsByBudget(
  tenantId: string,
  leads: Lead[],
  thresholds: { hotAmount: number; warmAmount: number }
): Promise<void> {
  const supabase = getSupabase();
  await Promise.all(
    leads.map((lead) => {
      const temperature = deriveTemperature(lead.estimatedValue, thresholds);
      return supabase.from("leads").update({ temperature }).eq("id", lead.id);
    })
  );
}


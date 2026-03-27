import { getSupabaseAdmin } from "@/lib/supabase";
import { getDefaultPhases } from "./taskTemplates";
import type { Lead } from "@/hooks/useLeads";
import type { Order } from "@/hooks/useOrders";

export type { Phase, Task, TaskAttachment, TaskComment } from "@/lib/services/taskTemplates";

// ── Interfaces ────────────────────────────────────────────────────────────────

export interface Project {
  id: string;
  tenantId: string;
  leadId: string;
  customerId?: string | null;
  estimateId?: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  clientCity?: string;
  totalAmount: number;
  status: "planning" | "in_progress" | "on_hold" | "completed" | "cancelled";
  assignedTo?: string;
  projectName?: string;
  assignedDesigner?: string;
  assignedSupervisor?: string;
  phases: import("./taskTemplates").Phase[];
  startDate?: string;
  expectedEndDate?: string;
  completedDate?: string;
  createdAt: string;
  updatedAt?: string;
  timeline: Array<{
    id: string;
    action: string;
    timestamp: string;
    updatedBy?: string;
    note?: string;
  }>;
  projectProgress?: number;
  healthStatus?: "on_track" | "at_risk" | "delayed";
}

export interface ActivityLogEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  performedBy?: string;
  performedByName?: string;
  metadata?: Record<string, any>;
  timestamp: string;
}

// ── Activity Log ──────────────────────────────────────────────────────────────
// Activity is tracked inline via the project's phases/timeline JSONB column.
// This function touches updated_at to signal a change occurred.

export async function logActivity(
  tenantId: string,
  projectId: string,
  entry: {
    action: string;
    entityType: string;
    entityId: string;
    performedBy?: string;
    performedByName?: string;
    metadata?: Record<string, any>;
  }
): Promise<void> {
  const supabase = getSupabaseAdmin();
  await supabase
    .from("projects")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", projectId);
}

// ── Create Project From Lead ──────────────────────────────────────────────────

export async function createProjectFromLead(
  lead: Lead,
  tenantId: string
): Promise<string> {
  if ((lead as any).projectId) {
    return (lead as any).projectId;
  }

  const supabase = getSupabaseAdmin();
  const phases = getDefaultPhases("Residential");
  const clientName = lead.name;
  const now = new Date().toISOString();

  const { data, error } = await supabase
    .from("projects")
    .insert({
      lead_id: lead.id,
      customer_id: (lead as any).customerId || (lead as any).customer_id || null,
      estimate_id: (lead as any).estimateId || null,
      name: `${clientName} - Interior`,
      client_name: clientName,
      client_email: lead.email,
      client_phone: lead.phone,
      client_city: (lead as any).city || null,
      contract_value: (lead as any).estimatedValue || 0,
      status: "planning",
      health_status: "on_track",
      progress: 0,
      phases: JSON.stringify(phases),
      created_at: now,
      updated_at: now,
    })
    .select("id")
    .single();

  if (error) throw error;

  const projectId = data.id;

  // Back-link lead to project and mark as converted
  await supabase
    .from("leads")
    .update({
      project_id: projectId,
      stage: "won",
      status: "converted",
      updated_at: now,
    })
    .eq("id", lead.id);

  return projectId;
}

// ── Create Project From Order ─────────────────────────────────────────────────

export async function createProjectFromOrder(
  order: Order,
  tenantId: string
): Promise<string> {
  const supabase = getSupabaseAdmin();
  const phases = getDefaultPhases((order as any).segment || "Residential");
  const clientName =
    (order as any).customerName || (order as any).clientName || "Unknown";
  const now = new Date().toISOString();

  const { data, error } = await supabase
    .from("projects")
    .insert({
      lead_id: null,
      estimate_id: order.id,
      name: `${clientName} - ${(order as any).segment || "Interior"}`,
      client_name: clientName,
      client_email:
        (order as any).customerEmail || (order as any).clientEmail || "",
      client_phone:
        (order as any).customerPhone || (order as any).clientPhone || "",
      client_city: (order as any).customerCity || null,
      contract_value: (order as any).totalAmount || 0,
      status: "planning",
      health_status: "on_track",
      manager_id: (order as any).assignedTo || null,
      progress: 0,
      phases: JSON.stringify(phases),
      created_at: now,
      updated_at: now,
    })
    .select("id")
    .single();

  if (error) throw error;

  const projectId = data.id;

  // Update the estimate/order to approved status
  await supabase
    .from("estimates")
    .update({ status: "approved", updated_at: now })
    .eq("id", order.id);

  return projectId;
}

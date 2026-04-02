import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getDefaultPhases } from "./taskTemplates";
import { COMPANY_ID } from "@/lib/constants";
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
  projectType?: string;
  carpetArea?: number;
  rooms?: Record<string, number>;
  stylePreference?: string;
  specialRequirements?: string;
  description?: string;
  assignedDesigner?: string;
  assignedSupervisor?: string;
  assignedAccountant?: string;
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
      tenant_id: COMPANY_ID,
      lead_id: lead.id,
      customer_id: (lead as any).customerId || (lead as any).customer_id || null,
      estimate_id: (lead as any).estimateId || null,
      project_name: `${clientName} - Interior`,
      client_name: clientName,
      client_email: lead.email,
      client_phone: lead.phone,
      client_city: (lead as any).city || null,
      total_amount: (lead as any).estimatedValue || 0,
      status: "planning",
      health_status: "on_track",
      project_progress: 0,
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

  // Insert default phases + tasks into normalized tables
  for (let pi = 0; pi < phases.length; pi++) {
    const phase = phases[pi];
    const { data: phaseRow, error: phaseErr } = await supabase
      .from("project_phases")
      .insert({
        project_id: projectId,
        tenant_id: COMPANY_ID,
        name: phase.name,
        sort_order: phase.order,
        status: "pending",
        created_at: now,
      })
      .select("id")
      .single();
    if (phaseErr || !phaseRow) continue;

    const taskInserts = phase.tasks.map((task: any) => ({
      phase_id: phaseRow.id,
      project_id: projectId,
      tenant_id: COMPANY_ID,
      name: task.name,
      status: "pending",
      progress: 0,
      created_at: now,
      updated_at: now,
    }));

    if (taskInserts.length > 0) {
      await supabase.from("project_tasks").insert(taskInserts);
    }
  }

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
      tenant_id: COMPANY_ID,
      lead_id: null,
      estimate_id: order.id,
      project_name: `${clientName} - ${(order as any).segment || "Interior"}`,
      client_name: clientName,
      client_email:
        (order as any).customerEmail || (order as any).clientEmail || "",
      client_phone:
        (order as any).customerPhone || (order as any).clientPhone || "",
      client_city: (order as any).customerCity || null,
      total_amount: (order as any).totalAmount || 0,
      status: "planning",
      health_status: "on_track",
      assigned_to: (order as any).assignedTo || null,
      project_progress: 0,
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

  // Insert default phases + tasks into normalized tables
  for (let pi = 0; pi < phases.length; pi++) {
    const phase = phases[pi];
    const { data: phaseRow, error: phaseErr } = await supabase
      .from("project_phases")
      .insert({
        project_id: projectId,
        tenant_id: COMPANY_ID,
        name: phase.name,
        sort_order: phase.order,
        status: "pending",
        created_at: now,
      })
      .select("id")
      .single();
    if (phaseErr || !phaseRow) continue;

    const taskInserts = phase.tasks.map((task: any) => ({
      phase_id: phaseRow.id,
      project_id: projectId,
      tenant_id: COMPANY_ID,
      name: task.name,
      status: "pending",
      progress: 0,
      created_at: now,
      updated_at: now,
    }));

    if (taskInserts.length > 0) {
      await supabase.from("project_tasks").insert(taskInserts);
    }
  }

  return projectId;
}

// ── Create Project Direct (manual, no lead required) ──────────────────────────

export interface CreateProjectDirectData {
  project_name: string;
  project_type: string;
  description?: string;
  client_name: string;
  client_email?: string;
  client_phone?: string;
  client_city?: string;
  carpet_area?: number;
  rooms?: Record<string, number>;
  style_preference?: string;
  special_requirements?: string;
  start_date?: string;
  expected_end_date?: string;
  total_amount?: number;
  assigned_designer?: string;
  assigned_to?: string;
  assigned_supervisor?: string;
  site_photo_urls?: string[];
}

export async function createProjectDirect(
  data: CreateProjectDirectData
): Promise<string> {
  const supabase = getSupabaseAdmin();
  const phases = getDefaultPhases(data.project_type);
  const now = new Date().toISOString();

  // Pack extra fields not in schema into the plan column
  const planData: Record<string, any> = {};
  if (data.rooms && Object.keys(data.rooms).length > 0) planData.rooms = data.rooms;
  if (data.style_preference) planData.style_preference = data.style_preference;
  if (data.special_requirements) planData.special_requirements = data.special_requirements;
  if (data.description) planData.description = data.description;

  const { data: row, error } = await supabase
    .from("projects")
    .insert({
      tenant_id: COMPANY_ID,
      project_name: data.project_name,
      project_type: data.project_type,
      client_name: data.client_name,
      client_email: data.client_email || null,
      client_phone: data.client_phone || null,
      client_city: data.client_city || null,
      carpet_area: data.carpet_area || 0,
      total_amount: data.total_amount || 0,
      assigned_to: data.assigned_to || null,
      assigned_designer: data.assigned_designer || null,
      start_date: data.start_date || null,
      expected_end_date: data.expected_end_date || null,
      status: "planning",
      health_status: "on_track",
      project_progress: 0,
      plan: Object.keys(planData).length > 0 ? JSON.stringify(planData) : null,
      created_at: now,
      updated_at: now,
    })
    .select("id")
    .single();

  if (error) throw error;
  const projectId = row.id;

  // Insert phases + tasks into normalized tables
  for (let pi = 0; pi < phases.length; pi++) {
    const phase = phases[pi];
    const { data: phaseRow, error: phaseErr } = await supabase
      .from("project_phases")
      .insert({
        project_id: projectId,
        tenant_id: COMPANY_ID,
        name: phase.name,
        sort_order: phase.order,
        status: "pending",
        created_at: now,
      })
      .select("id")
      .single();
    if (phaseErr || !phaseRow) continue;

    const taskInserts = phase.tasks.map((task) => ({
      phase_id: phaseRow.id,
      project_id: projectId,
      tenant_id: COMPANY_ID,
      name: task.name,
      status: "pending",
      progress: 0,
      created_at: now,
      updated_at: now,
    }));

    if (taskInserts.length > 0) {
      const { data: taskRows, error: taskErr } = await supabase
        .from("project_tasks")
        .insert(taskInserts)
        .select("id");

      // Attach site photos to first task of first phase
      if (!taskErr && taskRows && pi === 0 && data.site_photo_urls?.length) {
        const firstTaskId = taskRows[0]?.id;
        if (firstTaskId) {
          await supabase.from("task_attachments").insert(
            data.site_photo_urls.map((url) => ({
              task_id: firstTaskId,
              tenant_id: COMPANY_ID,
              name: "Site photo",
              url,
              uploaded_by: "admin",
              uploaded_at: now,
            }))
          );
        }
      }
    }
  }

  return projectId;
}

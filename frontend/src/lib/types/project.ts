// Pure types — no server imports, safe to use in client components
export type { Phase, Task, TaskAttachment, TaskComment } from "@/lib/services/taskTemplates";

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
  phases: import("@/lib/services/taskTemplates").Phase[];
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

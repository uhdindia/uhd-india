"use client";

import { useCallback, useMemo, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase/client";
import type { Project, ActivityLogEntry, CreateProjectDirectData } from "@/lib/types/project";

export type { CreateProjectDirectData };
import type { Phase, Task } from "@/lib/services/taskTemplates";

export type { Project };

// ---------------------------------------------------------------------------
// Map DB row → Project (phases start empty; loaded on detail open)
// ---------------------------------------------------------------------------

function mapRowToProject(row: any): Project {
  let planData: Record<string, any> = {};
  try { planData = row.plan ? JSON.parse(row.plan) : {}; } catch { /* ignore */ }

  return {
    id: row.id,
    tenantId: "",
    leadId: row.lead_id ?? "",
    estimateId: undefined,
    clientName: row.client_name ?? row.name ?? "",
    clientEmail: row.client_email ?? "",
    clientPhone: row.client_phone ?? "",
    clientCity: row.client_city ?? undefined,
    totalAmount: Number(row.total_amount) || Number(row.budget) || 0,
    status: row.status ?? "planning",
    projectName: row.project_name ?? row.name ?? "",
    projectType: row.project_type ?? planData.project_type ?? undefined,
    carpetArea: row.carpet_area ? Number(row.carpet_area) : undefined,
    rooms: planData.rooms ?? undefined,
    stylePreference: planData.style_preference ?? undefined,
    specialRequirements: planData.special_requirements ?? undefined,
    description: planData.description ?? undefined,
    assignedDesigner: row.assigned_designer ?? undefined,
    assignedSupervisor: row.assigned_supervisor ?? planData.assigned_supervisor ?? undefined,
    assignedAccountant: row.assigned_accountant ?? planData.assigned_accountant ?? undefined,
    assignedTo: row.assigned_to ?? undefined,
    phases: [],
    startDate: row.start_date ?? undefined,
    expectedEndDate: row.expected_end_date ?? row.end_date ?? undefined,
    completedDate: undefined,
    createdAt: row.created_at ?? "",
    updatedAt: row.updated_at,
    timeline: [],
    projectProgress: row.project_progress ?? row.progress ?? 0,
    healthStatus: row.health_status ?? "on_track",
  };
}

// ---------------------------------------------------------------------------
// Enrichment: progress, overdue, health (computed from normalized phases)
// ---------------------------------------------------------------------------

function enrichProjects(rawProjects: Project[]): Project[] {
  const now = new Date();

  return rawProjects.map((project) => {
    let totalOverdue = 0;

    const enrichedPhases = project.phases.map((phase) => {
      const total = phase.tasks?.length || 0;
      let phaseOverdueCount = 0;

      const enrichedTasks =
        phase.tasks?.map((task) => {
          const isOverdue =
            task.status !== "completed" &&
            task.dueDate &&
            new Date(task.dueDate) < now;
          if (isOverdue) {
            phaseOverdueCount++;
            totalOverdue++;
          }
          return { ...task, isOverdue: !!isOverdue };
        }) || [];

      const progressPercentage =
        total > 0
          ? Math.round(
              enrichedTasks.reduce(
                (sum, t) =>
                  sum + (t.progress ?? (t.status === "completed" ? 100 : 0)),
                0
              ) / total
            )
          : 0;

      const isDelayed = total > 0 && phaseOverdueCount / total > 0.3;

      return { ...phase, tasks: enrichedTasks, progressPercentage, isDelayed };
    });

    const projectProgress =
      enrichedPhases.length > 0
        ? Math.round(
            enrichedPhases.reduce(
              (sum, p) => sum + (p.progressPercentage || 0),
              0
            ) / enrichedPhases.length
          )
        : (project.projectProgress ?? 0);

    const anyPhaseDelayed = enrichedPhases.some((p) => p.isDelayed);
    const healthStatus: "on_track" | "at_risk" | "delayed" = anyPhaseDelayed
      ? "delayed"
      : totalOverdue > 0
      ? "at_risk"
      : "on_track";

    return { ...project, phases: enrichedPhases, projectProgress, healthStatus };
  });
}

// ---------------------------------------------------------------------------
// Status notification helper (fire-and-forget)
// ---------------------------------------------------------------------------

function sendStatusNotification(payload: {
  tenantId: string;
  projectId: string;
  clientEmail: string;
  clientName: string;
  projectName: string;
  statusType: "project" | "phase";
  entityName: string;
  newStatus: string;
}) {
  fetch("/api/status-notification", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }).catch((err) => console.error("Status notification failed:", err));
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useProjects(tenantId?: string | null) {
  const queryClient = useQueryClient();
  const qk = ["projects"] as const;

  // Track whether auth session is ready before enabling the query
  const [authToken, setAuthToken] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    getSupabase().auth.getSession().then(({ data: { session } }) => {
      setAuthToken(session?.access_token ?? null);
    });
    const { data: { subscription } } = getSupabase().auth.onAuthStateChange((_event, session) => {
      setAuthToken(session?.access_token ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  const { data: projects = [], isLoading: loading } = useQuery({
    queryKey: qk,
    enabled: authToken !== undefined, // wait until auth is resolved
    queryFn: async () => {
      // Re-read session at query time in case token refreshed
      const { data: { session } } = await getSupabase().auth.getSession();
      const token = session?.access_token;
      if (!token) return [];
      const res = await fetch("/api/projects", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        console.error("[useProjects] GET /api/projects failed:", res.status, await res.text().catch(() => ""));
        return [];
      }
      const { projects: rows } = await res.json();
      const raw = (rows ?? []).map(mapRowToProject);
      return enrichProjects(raw);
    },
    staleTime: 30000,
  });

  const invalidate = useCallback(
    () => queryClient.invalidateQueries({ queryKey: qk }),
    [queryClient]
  );

  // -----------------------------------------------------------------------
  // getAuthToken — shared helper
  // -----------------------------------------------------------------------
  const getAuthToken = async (): Promise<string | null> => {
    const { data: { session } } = await getSupabase().auth.getSession();
    return session?.access_token ?? null;
  };

  const stats = useMemo(() => {
    return {
      planning: projects.filter((p) => p.status === "planning").length,
      inProgress: projects.filter((p) => p.status === "in_progress").length,
      onHold: projects.filter((p) => p.status === "on_hold").length,
      completed: projects.filter((p) => p.status === "completed").length,
      totalValue: projects.reduce((sum, p) => sum + (p.totalAmount || 0), 0),
      atRisk: projects.filter((p) => p.healthStatus === "at_risk").length,
      delayed: projects.filter((p) => p.healthStatus === "delayed").length,
      totalOverdueTasks: projects.reduce(
        (sum, p) =>
          sum +
          p.phases.reduce(
            (s, ph) =>
              s + (ph.tasks?.filter((t) => (t as any).isOverdue).length || 0),
            0
          ),
        0
      ),
    };
  }, [projects]);

  // -----------------------------------------------------------------------
  // reloadProjectDetail — fetch full project with phases/tasks/attachments
  // -----------------------------------------------------------------------
  const reloadProjectDetail = useCallback(
    async (projectId: string): Promise<Project | null> => {
      try {
        const token = await getAuthToken();
        const res = await fetch(`/api/projects/${projectId}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) return null;
        const { project: raw } = await res.json();
        if (!raw) return null;
        const mapped = mapRowToProject(raw);
        // Phases already enriched server-side — attach them back
        mapped.phases = raw.phases ?? [];
        return mapped;
      } catch {
        return null;
      }
    },
    []
  );

  // -----------------------------------------------------------------------
  // updateProject
  // -----------------------------------------------------------------------
  const updateProject = useCallback(
    async (projectId: string, updates: Partial<Project>) => {
      try {
        const token = await getAuthToken();
        const res = await fetch(`/api/projects/${projectId}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(updates),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || "Update failed");
        }

        void fetch(`/api/projects/${projectId}/activity`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          body: JSON.stringify({ action: "Project updated", entityType: "project", entityId: projectId }),
        });

        if (updates.status !== undefined) {
          const project = projects.find((p) => p.id === projectId);
          if (project?.clientEmail) {
            sendStatusNotification({
              tenantId: tenantId ?? "",
              projectId,
              clientEmail: project.clientEmail,
              clientName: project.clientName || "",
              projectName: project.projectName || "",
              statusType: "project",
              entityName: project.projectName || "",
              newStatus: updates.status,
            });
          }
        }

        invalidate();
        return true;
      } catch (error) {
        console.error("Error updating project:", error);
        return false;
      }
    },
    [tenantId, projects, invalidate]
  );

  // -----------------------------------------------------------------------
  // updatePhase → calls PATCH /api/projects/[id]/phase
  // -----------------------------------------------------------------------
  const updatePhase = useCallback(
    async (projectId: string, phaseId: string, newStatus: Phase["status"]) => {
      try {
        const token = await getAuthToken();
        const res = await fetch(`/api/projects/${projectId}/phase`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ phase_id: phaseId, status: newStatus }),
        });
        if (!res.ok) throw new Error("Failed to update phase");

        void fetch(`/api/projects/${projectId}/activity`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          body: JSON.stringify({ action: `Phase marked as ${newStatus}`, entityType: "phase", entityId: phaseId }),
        });

        invalidate();
        return true;
      } catch (error) {
        console.error("Error updating phase:", error);
        return false;
      }
    },
    [tenantId, invalidate]
  );

  // -----------------------------------------------------------------------
  // updateTask → calls PATCH /api/projects/[id]/task
  // -----------------------------------------------------------------------
  const updateTask = useCallback(
    async (
      projectId: string,
      _phaseId: string,
      taskId: string,
      updates: Partial<Task>
    ) => {
      try {
        const token = await getAuthToken();

        const apiUpdates: Record<string, any> = {};
        if (updates.status !== undefined) apiUpdates.status = updates.status;
        if (updates.progress !== undefined) apiUpdates.progress = updates.progress;
        if (updates.notes !== undefined) apiUpdates.notes = updates.notes;
        if (updates.assignedTo !== undefined) apiUpdates.assigned_to = updates.assignedTo;
        if (updates.dueDate !== undefined) apiUpdates.due_date = updates.dueDate;

        const res = await fetch(`/api/projects/${projectId}/task`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ task_id: taskId, updates: apiUpdates }),
        });
        if (!res.ok) throw new Error("Failed to update task");

        void fetch(`/api/projects/${projectId}/activity`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          body: JSON.stringify({
            action: updates.progress !== undefined ? `Task progress updated to ${updates.progress}%` : `Task ${updates.status === "completed" ? "completed" : "updated"}`,
            entityType: "task",
            entityId: taskId,
          }),
        });

        invalidate();
        return true;
      } catch (error) {
        console.error("Error updating task:", error);
        return false;
      }
    },
    [tenantId, invalidate]
  );

  // -----------------------------------------------------------------------
  // addTaskAttachment → upload to /api/upload, then POST /api/projects/[id]/attachment
  // -----------------------------------------------------------------------
  const addTaskAttachment = useCallback(
    async (
      projectId: string,
      _phaseId: string,
      taskId: string,
      file: File,
      uploadedBy: string
    ) => {
      try {
        const token = await getAuthToken();

        // 1. Upload file to Cloudinary via /api/upload
        const formData = new FormData();
        formData.append("file", file);
        formData.append("folder", "projects");
        const uploadRes = await fetch("/api/upload", {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: formData,
        });
        if (!uploadRes.ok) throw new Error("Upload failed");
        const { url } = await uploadRes.json();

        // 2. Save attachment record
        const res = await fetch(`/api/projects/${projectId}/attachment`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            task_id: taskId,
            name: file.name,
            url,
            uploaded_by: uploadedBy,
          }),
        });
        if (!res.ok) throw new Error("Failed to save attachment");

        void fetch(`/api/projects/${projectId}/activity`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          body: JSON.stringify({ action: `File "${file.name}" uploaded to task`, entityType: "attachment", entityId: taskId, performedBy: uploadedBy, metadata: { fileName: file.name, url } }),
        });

        invalidate();
        return true;
      } catch (error) {
        console.error("Error adding attachment:", error);
        return false;
      }
    },
    [tenantId, invalidate]
  );

  // -----------------------------------------------------------------------
  // addTaskComment → POST /api/projects/[id]/comment
  // -----------------------------------------------------------------------
  const addTaskComment = useCallback(
    async (
      projectId: string,
      _phaseId: string,
      taskId: string,
      text: string,
      authorId: string,
      authorName: string,
      isInternal: boolean
    ) => {
      try {
        const token = await getAuthToken();
        const res = await fetch(`/api/projects/${projectId}/comment`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            task_id: taskId,
            text,
            author_id: authorId,
            author_name: authorName,
            is_internal: isInternal,
          }),
        });
        if (!res.ok) throw new Error("Failed to save comment");

        void fetch(`/api/projects/${projectId}/activity`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          body: JSON.stringify({ action: `Comment added to task${isInternal ? " (internal)" : ""}`, entityType: "comment", entityId: taskId, performedBy: authorId, performedByName: authorName }),
        });

        invalidate();
        return true;
      } catch (error) {
        console.error("Error adding comment:", error);
        return false;
      }
    },
    [tenantId, invalidate]
  );

  // -----------------------------------------------------------------------
  // assignRole — updates DB column, sends email notification
  // -----------------------------------------------------------------------
  const assignRole = useCallback(
    async (
      projectId: string,
      role: "designer" | "supervisor" | "accountant" | "manager",
      userId: string,
      name: string,
      email?: string
    ) => {
      try {
        const token = await getAuthToken();
        const res = await fetch(`/api/projects/${projectId}/assign-role`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ role, userId }),
        });
        if (!res.ok) {
          const json = await res.json().catch(() => ({}));
          throw new Error(json.error ?? "Failed to assign role");
        }

        void fetch(`/api/projects/${projectId}/activity`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          body: JSON.stringify({ action: `${role.charAt(0).toUpperCase() + role.slice(1)} assigned: ${name}`, entityType: "project", entityId: projectId, metadata: { role, userId, name } }),
        });

        if (email) {
          const project = projects.find((p) => p.id === projectId);
          fetch("/api/send-email", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              type: "project_assigned",
              memberEmail: email,
              memberName: name,
              role,
              projectName: project?.projectName || "",
              tenantBusinessName: null,
            }),
          }).catch((err) => console.error("Project assignment notification failed:", err));
        }

        invalidate();
        return true;
      } catch (error) {
        console.error("Error assigning role:", error);
        return false;
      }
    },
    [tenantId, projects, invalidate]
  );

  // -----------------------------------------------------------------------
  // fetchActivityLog — calls GET /api/projects/[id]/activity
  // -----------------------------------------------------------------------
  const fetchActivityLog = useCallback(
    async (projectId: string): Promise<ActivityLogEntry[]> => {
      try {
        const token = await getAuthToken();
        const res = await fetch(`/api/projects/${projectId}/activity`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) return [];
        const { entries } = await res.json();
        return (entries ?? []) as ActivityLogEntry[];
      } catch {
        return [];
      }
    },
    []
  );

  // -----------------------------------------------------------------------
  // deleteProject — calls DELETE /api/projects/[id]
  // -----------------------------------------------------------------------
  const deleteProject = useCallback(
    async (projectId: string): Promise<boolean> => {
      try {
        const token = await getAuthToken();
        const res = await fetch(`/api/projects/${projectId}`, {
          method: "DELETE",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) return false;
        invalidate();
        return true;
      } catch {
        return false;
      }
    },
    [invalidate]
  );

  // -----------------------------------------------------------------------
  // createProject — manual project creation via server-side API route
  // -----------------------------------------------------------------------
  const createProject = useCallback(
    async (data: CreateProjectDirectData): Promise<string> => {
      const token = await getAuthToken();
      const res = await fetch("/api/projects/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(data),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to create project");

      invalidate();
      return json.projectId as string;
    },
    [invalidate]
  );

  return {
    projects,
    stats,
    loading,
    updateProject,
    updatePhase,
    updateTask,
    fetchActivityLog,
    deleteProject,
    addTaskAttachment,
    addTaskComment,
    assignRole,
    createProject,
    reloadProjectDetail,
  };
}

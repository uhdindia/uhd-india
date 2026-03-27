"use client";

import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase";
import type { Project, ActivityLogEntry } from "@/lib/services/projectService";
import { logActivity } from "@/lib/services/projectService";
import type { Phase, Task, TaskAttachment, TaskComment } from "@/lib/services/taskTemplates";

export type { Project };

// Supabase migration:
//   - projects stored in public.projects table
//   - phases stored as JSONB array in projects.phases column
//   - no subcollections needed
//   - tenantId param kept for backward compat but ignored internally

function mapRowToProject(row: any): Project {
  return {
    id: row.id,
    tenantId: "",
    leadId: row.lead_id ?? "",
    estimateId: undefined,
    clientName: row.name ?? "",
    clientEmail: "",
    clientPhone: "",
    clientCity: undefined,
    totalAmount: Number(row.budget) || 0,
    status: row.status ?? "planning",
    projectName: row.name ?? "",
    assignedDesigner: undefined,
    assignedSupervisor: undefined,
    assignedTo: row.assigned_to ?? undefined,
    phases: Array.isArray(row.phases)
      ? row.phases
      : row.phases
      ? JSON.parse(row.phases)
      : [],
    startDate: row.start_date ?? undefined,
    expectedEndDate: row.end_date ?? undefined,
    completedDate: undefined,
    createdAt: row.created_at ?? "",
    updatedAt: row.updated_at,
    timeline: [],
    projectProgress: row.progress ?? 0,
    healthStatus: row.health_status ?? "on_track",
  };
}

// ---------------------------------------------------------------------------
// Enrichment: progress, overdue, health (computed from tasks in JSONB phases)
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
        : 0;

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

  const { data: projects = [], isLoading: loading } = useQuery({
    queryKey: qk,
    queryFn: async () => {
      const supabase = getSupabase();
      const { data } = await supabase
        .from("projects")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);
      const raw = (data ?? []).map(mapRowToProject);
      return enrichProjects(raw);
    },
    staleTime: 30000,
  });

  const invalidate = useCallback(
    () => queryClient.invalidateQueries({ queryKey: qk }),
    [queryClient]
  );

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
  // updateProject
  // -----------------------------------------------------------------------
  const updateProject = useCallback(
    async (projectId: string, updates: Partial<Project>) => {
      try {
        const supabase = getSupabase();
        const dbUpdates: Record<string, any> = {
          updated_at: new Date().toISOString(),
        };
        if (updates.status !== undefined) dbUpdates.status = updates.status;
        if (updates.projectName !== undefined) dbUpdates.name = updates.projectName;
        if (updates.startDate !== undefined) dbUpdates.start_date = updates.startDate;
        if (updates.expectedEndDate !== undefined) dbUpdates.end_date = updates.expectedEndDate;
        if (updates.completedDate !== undefined) dbUpdates.completed_date = updates.completedDate;
        if (updates.clientName !== undefined) dbUpdates.name = updates.clientName;
        if (updates.projectProgress !== undefined) dbUpdates.progress = updates.projectProgress;

        const { error } = await supabase
          .from("projects")
          .update(dbUpdates)
          .eq("id", projectId);
        if (error) throw error;

        logActivity(tenantId ?? "", projectId, {
          action: "Project updated",
          entityType: "project",
          entityId: projectId,
        }).catch(() => {});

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
  // updatePhase — reads phases JSONB, finds phase, updates status, writes back
  // -----------------------------------------------------------------------
  const updatePhase = useCallback(
    async (projectId: string, phaseId: string, newStatus: Phase["status"]) => {
      try {
        const supabase = getSupabase();
        const { data: row, error: fetchErr } = await supabase
          .from("projects")
          .select("phases, name, client_email, client_name")
          .eq("id", projectId)
          .single();
        if (fetchErr || !row) throw fetchErr ?? new Error("Project not found");

        const phases: Phase[] = Array.isArray(row.phases)
          ? row.phases
          : JSON.parse(row.phases ?? "[]");
        const updatedPhases = phases.map((ph) =>
          ph.id === phaseId ? { ...ph, status: newStatus } : ph
        );

        const { error: updateErr } = await supabase
          .from("projects")
          .update({ phases: updatedPhases, updated_at: new Date().toISOString() })
          .eq("id", projectId);
        if (updateErr) throw updateErr;

        const phaseName = phases.find((p) => p.id === phaseId)?.name || "Unknown";

        logActivity(tenantId ?? "", projectId, {
          action: `Phase "${phaseName}" marked as ${newStatus}`,
          entityType: "phase",
          entityId: phaseId,
        }).catch(() => {});

        const clientEmail = row.client_email;
        if (clientEmail) {
          sendStatusNotification({
            tenantId: tenantId ?? "",
            projectId,
            clientEmail,
            clientName: row.client_name || "",
            projectName: row.name || "",
            statusType: "phase",
            entityName: phaseName,
            newStatus,
          });
        }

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
  // updateTask — reads phases JSONB, finds task within phase, updates,
  //             auto-syncs progress<->status, auto-updates phase status
  // -----------------------------------------------------------------------
  const updateTask = useCallback(
    async (
      projectId: string,
      phaseId: string,
      taskId: string,
      updates: Partial<Task>
    ) => {
      try {
        const supabase = getSupabase();
        const { data: row, error: fetchErr } = await supabase
          .from("projects")
          .select("phases")
          .eq("id", projectId)
          .single();
        if (fetchErr || !row) throw fetchErr ?? new Error("Project not found");

        const phases: Phase[] = Array.isArray(row.phases)
          ? row.phases
          : JSON.parse(row.phases ?? "[]");

        const updatedPhases = phases.map((phase) => {
          if (phase.id !== phaseId) return phase;

          const updatedTasks = phase.tasks.map((task) => {
            if (task.id !== taskId) return task;

            let updatedTask = { ...task };

            if (updates.name !== undefined) updatedTask.name = updates.name;
            if (updates.notes !== undefined) updatedTask.notes = updates.notes;
            if (updates.assignedTo !== undefined) updatedTask.assignedTo = updates.assignedTo;
            if (updates.dueDate !== undefined) updatedTask.dueDate = updates.dueDate;

            // Progress-status auto-sync
            if (updates.progress !== undefined) {
              updatedTask.progress = updates.progress;
              if (updates.progress === 100) {
                updatedTask.status = "completed";
                updatedTask.completedAt = new Date().toISOString();
              } else if (updates.progress > 0) {
                updatedTask.status = "in_progress";
                updatedTask.completedAt = undefined;
              } else {
                updatedTask.status = "pending";
                updatedTask.completedAt = undefined;
              }
            } else if (updates.status !== undefined) {
              updatedTask.status = updates.status;
              if (updates.status === "completed") {
                updatedTask.progress = 100;
                updatedTask.completedAt = new Date().toISOString();
              }
            }

            return updatedTask;
          });

          // Auto-update phase status from all tasks
          const allCompleted = updatedTasks.every((t) => t.status === "completed");
          const anyActive = updatedTasks.some(
            (t) => t.status === "in_progress" || t.status === "completed"
          );
          const phaseStatus = allCompleted
            ? "completed"
            : anyActive
            ? "in_progress"
            : "pending";

          return { ...phase, tasks: updatedTasks, status: phaseStatus };
        });

        const { error: updateErr } = await supabase
          .from("projects")
          .update({ phases: updatedPhases, updated_at: new Date().toISOString() })
          .eq("id", projectId);
        if (updateErr) throw updateErr;

        logActivity(tenantId ?? "", projectId, {
          action:
            updates.progress !== undefined
              ? `Task progress updated to ${updates.progress}%`
              : `Task "${updates.status === "completed" ? "completed" : "updated"}"`,
          entityType: "task",
          entityId: taskId,
        }).catch(() => {});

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
  // addTaskAttachment — uploads via /api/upload, updates task attachments in JSONB
  // -----------------------------------------------------------------------
  const addTaskAttachment = useCallback(
    async (
      projectId: string,
      phaseId: string,
      taskId: string,
      file: File,
      uploadedBy: string
    ) => {
      try {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("folder", "projects");
        const uploadRes = await fetch("/api/upload", { method: "POST", body: formData });
        if (!uploadRes.ok) throw new Error("Upload failed");
        const { url } = await uploadRes.json();

        const supabase = getSupabase();
        const { data: row, error: fetchErr } = await supabase
          .from("projects")
          .select("phases")
          .eq("id", projectId)
          .single();
        if (fetchErr || !row) throw fetchErr ?? new Error("Project not found");

        const phases: Phase[] = Array.isArray(row.phases)
          ? row.phases
          : JSON.parse(row.phases ?? "[]");

        const newAttachment: TaskAttachment = {
          name: file.name,
          url,
          uploadedAt: new Date().toISOString(),
          uploadedBy,
        };

        const updatedPhases = phases.map((phase) => {
          if (phase.id !== phaseId) return phase;
          return {
            ...phase,
            tasks: phase.tasks.map((task) => {
              if (task.id !== taskId) return task;
              return {
                ...task,
                attachments: [...(task.attachments ?? []), newAttachment],
              };
            }),
          };
        });

        const { error: updateErr } = await supabase
          .from("projects")
          .update({ phases: updatedPhases, updated_at: new Date().toISOString() })
          .eq("id", projectId);
        if (updateErr) throw updateErr;

        logActivity(tenantId ?? "", projectId, {
          action: `File "${file.name}" uploaded to task`,
          entityType: "attachment",
          entityId: taskId,
          performedBy: uploadedBy,
          metadata: { fileName: file.name, url },
        }).catch(() => {});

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
  // addTaskComment — updates task comments array in JSONB
  // -----------------------------------------------------------------------
  const addTaskComment = useCallback(
    async (
      projectId: string,
      phaseId: string,
      taskId: string,
      text: string,
      authorId: string,
      authorName: string,
      isInternal: boolean
    ) => {
      try {
        const supabase = getSupabase();
        const { data: row, error: fetchErr } = await supabase
          .from("projects")
          .select("phases")
          .eq("id", projectId)
          .single();
        if (fetchErr || !row) throw fetchErr ?? new Error("Project not found");

        const phases: Phase[] = Array.isArray(row.phases)
          ? row.phases
          : JSON.parse(row.phases ?? "[]");

        const newComment: TaskComment = {
          id: crypto.randomUUID(),
          text,
          authorId,
          authorName,
          createdAt: new Date().toISOString(),
          isInternal,
        };

        const updatedPhases = phases.map((phase) => {
          if (phase.id !== phaseId) return phase;
          return {
            ...phase,
            tasks: phase.tasks.map((task) => {
              if (task.id !== taskId) return task;
              return {
                ...task,
                comments: [...(task.comments ?? []), newComment],
              };
            }),
          };
        });

        const { error: updateErr } = await supabase
          .from("projects")
          .update({ phases: updatedPhases, updated_at: new Date().toISOString() })
          .eq("id", projectId);
        if (updateErr) throw updateErr;

        logActivity(tenantId ?? "", projectId, {
          action: `Comment added to task${isInternal ? " (internal)" : ""}`,
          entityType: "comment",
          entityId: taskId,
          performedBy: authorId,
          performedByName: authorName,
        }).catch(() => {});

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
  // assignRole — maps role to DB column, updates, sends email notification
  // -----------------------------------------------------------------------
  const assignRole = useCallback(
    async (
      projectId: string,
      role: "designer" | "supervisor" | "manager",
      userId: string,
      name: string,
      email?: string
    ) => {
      try {
        const supabase = getSupabase();

        // All roles map to assigned_to for now (single-company app)
        const { error } = await supabase
          .from("projects")
          .update({
            assigned_to: userId,
            updated_at: new Date().toISOString(),
          })
          .eq("id", projectId);
        if (error) throw error;

        logActivity(tenantId ?? "", projectId, {
          action: `${role.charAt(0).toUpperCase() + role.slice(1)} assigned: ${name}`,
          entityType: "project",
          entityId: projectId,
          metadata: { role, userId, name },
        }).catch(() => {});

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
  // fetchActivityLog — no activity_log subcollection in Supabase schema
  // -----------------------------------------------------------------------
  const fetchActivityLog = useCallback(
    async (_projectId: string): Promise<ActivityLogEntry[]> => {
      // Activity is tracked via updated_at on the project row.
      // Return empty array — callers handle missing logs gracefully.
      return [];
    },
    []
  );

  return {
    projects,
    stats,
    loading,
    updateProject,
    updatePhase,
    updateTask,
    fetchActivityLog,
    addTaskAttachment,
    addTaskComment,
    assignRole,
  };
}

import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/supabaseServer";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const { task_id, updates } = await req.json();
  if (!task_id || !updates) {
    return NextResponse.json({ error: "task_id and updates are required" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { id: projectId } = await params;
  const dbUpdates: Record<string, any> = { updated_at: new Date().toISOString() };

  if (updates.status !== undefined) {
    dbUpdates.status = updates.status;
    if (updates.status === "completed") {
      dbUpdates.progress = 100;
      dbUpdates.completed_at = new Date().toISOString();
    }
  }
  if (updates.progress !== undefined) {
    dbUpdates.progress = updates.progress;
    if (updates.progress === 100) {
      dbUpdates.status = "completed";
      dbUpdates.completed_at = new Date().toISOString();
    } else if (updates.progress > 0) {
      dbUpdates.status = "in_progress";
    } else {
      dbUpdates.status = "pending";
    }
  }
  if (updates.notes !== undefined) dbUpdates.notes = updates.notes;
  if (updates.assigned_to !== undefined) dbUpdates.assigned_to = updates.assigned_to;
  if (updates.due_date !== undefined) dbUpdates.due_date = updates.due_date;

  const { error: taskErr } = await supabase
    .from("project_tasks")
    .update(dbUpdates)
    .eq("id", task_id);

  if (taskErr) {
    console.error("[PATCH /api/projects/[id]/task]", taskErr);
    return NextResponse.json({ error: taskErr.message }, { status: 500 });
  }

  // Recalculate phase status from all sibling tasks
  const { data: taskRow } = await supabase
    .from("project_tasks")
    .select("phase_id, name")
    .eq("id", task_id)
    .single();

  if (taskRow?.phase_id) {
    const { data: siblingTasks } = await supabase
      .from("project_tasks")
      .select("status")
      .eq("phase_id", taskRow.phase_id);

    if (siblingTasks && siblingTasks.length > 0) {
      const allCompleted = siblingTasks.every((t: any) => t.status === "completed");
      const anyActive = siblingTasks.some(
        (t: any) => t.status === "in_progress" || t.status === "completed"
      );
      const phaseStatus = allCompleted ? "completed" : anyActive ? "in_progress" : "pending";

      await supabase
        .from("project_phases")
        .update({ status: phaseStatus })
        .eq("id", taskRow.phase_id);
    }
  }

  // Recalculate overall project_progress from ALL tasks
  const { data: allProjectTasks } = await supabase
    .from("project_tasks")
    .select("status")
    .eq("project_id", projectId);

  if (allProjectTasks && allProjectTasks.length > 0) {
    const completedCount = allProjectTasks.filter((t: any) => t.status === "completed").length;
    const projectProgress = Math.round((completedCount / allProjectTasks.length) * 100);
    await supabase
      .from("projects")
      .update({ project_progress: projectProgress, updated_at: new Date().toISOString() })
      .eq("id", projectId);
  }

  // Insert activity log entry
  const taskName = taskRow?.name ?? "task";
  const action = updates.status === "completed"
    ? `Task completed: "${taskName}"`
    : updates.status
    ? `Task status → ${updates.status.replace(/_/g, " ")}: "${taskName}"`
    : updates.progress !== undefined
    ? `Task progress ${updates.progress}%: "${taskName}"`
    : `Task updated: "${taskName}"`;

  try {
    await supabase.from("project_activity_log").insert({
      project_id: projectId,
      action,
      entity_type: "task",
      entity_id: task_id,
      performed_by: user.id,
      performed_by_name: user.email,
      created_at: new Date().toISOString(),
    });
  } catch { /* ignore if table doesn't exist yet */ }

  return NextResponse.json({ ok: true });
}

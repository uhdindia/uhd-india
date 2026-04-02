import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/supabaseServer";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const supabase = getSupabaseAdmin();
  const { id: projectId } = await params;

  // 1. Fetch project row
  const { data: project, error: projErr } = await supabase
    .from("projects")
    .select("*")
    .eq("id", projectId)
    .single();

  if (projErr || !project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  // 2. Fetch phases
  const { data: phases } = await supabase
    .from("project_phases")
    .select("*")
    .eq("project_id", projectId)
    .order("sort_order", { ascending: true });

  const phaseList = phases ?? [];

  // 3. Fetch tasks
  const { data: tasks } = await supabase
    .from("project_tasks")
    .select("*")
    .eq("project_id", projectId);

  const taskList = tasks ?? [];
  const taskIds = taskList.map((t: any) => t.id);

  // 4. Fetch attachments
  let attachments: any[] = [];
  if (taskIds.length > 0) {
    const { data: atts } = await supabase
      .from("task_attachments")
      .select("*")
      .in("task_id", taskIds);
    attachments = atts ?? [];
  }

  // 5. Fetch comments
  let comments: any[] = [];
  if (taskIds.length > 0) {
    const { data: cmts } = await supabase
      .from("task_comments")
      .select("*")
      .in("task_id", taskIds)
      .order("created_at", { ascending: true });
    comments = cmts ?? [];
  }

  // 6. Stitch together phases → tasks → attachments/comments
  const enrichedPhases = phaseList.map((phase: any) => {
    const phaseTasks = taskList
      .filter((t: any) => t.phase_id === phase.id)
      .map((task: any) => ({
        id: task.id,
        name: task.name,
        status: task.status ?? "pending",
        progress: task.progress ?? 0,
        notes: task.notes ?? "",
        assignedTo: task.assigned_to ?? undefined,
        dueDate: task.due_date ?? undefined,
        completedAt: task.completed_at ?? undefined,
        attachments: attachments
          .filter((a: any) => a.task_id === task.id)
          .map((a: any) => ({
            id: a.id,
            name: a.name,
            url: a.url,
            uploadedAt: a.uploaded_at,
            uploadedBy: a.uploaded_by,
          })),
        comments: comments
          .filter((c: any) => c.task_id === task.id)
          .map((c: any) => ({
            id: c.id,
            text: c.text,
            authorId: c.author_id,
            authorName: c.author_name,
            createdAt: c.created_at,
            isInternal: c.is_internal ?? false,
          })),
      }));

    const total = phaseTasks.length;
    const progressPercentage =
      total > 0
        ? Math.round(
            phaseTasks.reduce(
              (sum: number, t: any) =>
                sum + (t.progress ?? (t.status === "completed" ? 100 : 0)),
              0
            ) / total
          )
        : 0;

    return {
      id: phase.id,
      name: phase.name,
      order: phase.sort_order,
      status: phase.status ?? "pending",
      tasks: phaseTasks,
      progressPercentage,
    };
  });

  return NextResponse.json({
    project: { ...project, phases: enrichedPhases },
  });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const { id } = await params;
  const body = await req.json();
  const supabase = getSupabaseAdmin();

  const allowed = ["status", "health_status", "assigned_to", "assigned_designer", "assigned_supervisor", "project_progress", "assigned_accountant", "assigned_accountant_name", "project_name", "total_amount", "expected_end_date", "plan"];
  const updates: Record<string, any> = {};
  for (const key of allowed) {
    if (key in body) updates[key] = body[key];
  }
  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No valid fields" }, { status: 400 });
  }
  updates.updated_at = new Date().toISOString();

  const { error } = await supabase.from("projects").update(updates).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const supabase = getSupabaseAdmin();
  const { id: projectId } = await params;

  // Clean up activity log
  try { await supabase.from("project_activity_log").delete().eq("project_id", projectId); } catch { /* ignore */ }

  // Get task IDs so we can delete attachments + comments
  const { data: tasks } = await supabase
    .from("project_tasks")
    .select("id")
    .eq("project_id", projectId);

  const taskIds = (tasks ?? []).map((t: any) => t.id);
  if (taskIds.length > 0) {
    try { await supabase.from("task_attachments").delete().in("task_id", taskIds); } catch { /* ignore */ }
    try { await supabase.from("task_comments").delete().in("task_id", taskIds); } catch { /* ignore */ }
  }

  try { await supabase.from("project_tasks").delete().eq("project_id", projectId); } catch { /* ignore */ }
  try { await supabase.from("project_phases").delete().eq("project_id", projectId); } catch { /* ignore */ }

  const { error } = await supabase.from("projects").delete().eq("id", projectId);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

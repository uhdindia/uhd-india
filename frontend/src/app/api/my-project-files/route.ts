import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { verifyAuth } from "@/lib/supabaseServer";

/**
 * GET /api/my-project-files?projectId=xxx[&email=xxx]
 * Returns task attachments for the given project, grouped by phase and task.
 * Accepts Bearer JWT (Supabase session) OR ?email= param (storefront OTP users).
 */
export async function GET(req: NextRequest) {
  const projectId = req.nextUrl.searchParams.get("projectId");
  if (!projectId) {
    return NextResponse.json({ error: "projectId is required" }, { status: 400 });
  }

  let email: string;
  const authHeader = req.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const { user, response: authError } = await verifyAuth(req);
    if (authError) return authError;
    if (!user?.email) {
      return NextResponse.json({ error: "Token missing email claim" }, { status: 401 });
    }
    email = user.email.toLowerCase();
  } else {
    const emailParam = req.nextUrl.searchParams.get("email");
    if (!emailParam) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    email = emailParam.toLowerCase();
  }

  try {
    const supabase = getSupabaseAdmin();

    // Verify project ownership — client_email must match
    const { data: project, error: projError } = await supabase
      .from("projects")
      .select("id, client_email, client_name")
      .eq("id", projectId)
      .single();

    if (projError || !project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    if ((project.client_email || "").toLowerCase() !== email) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Fetch phases
    const { data: phases } = await supabase
      .from("project_phases")
      .select("id, name, sort_order")
      .eq("project_id", projectId)
      .order("sort_order", { ascending: true });

    const phaseMap = new Map<string, string>();
    (phases || []).forEach((p: any) => phaseMap.set(p.id, p.name));

    // Fetch tasks with their phase_id
    const { data: tasks } = await supabase
      .from("project_tasks")
      .select("id, name, phase_id")
      .eq("project_id", projectId);

    if (!tasks?.length) {
      return NextResponse.json({ files: [] });
    }

    const taskMap = new Map<string, { name: string; phaseId: string }>();
    tasks.forEach((t: any) => taskMap.set(t.id, { name: t.name, phaseId: t.phase_id }));

    const taskIds = tasks.map((t: any) => t.id);

    // Fetch attachments
    const { data: attachments, error: attError } = await supabase
      .from("task_attachments")
      .select("id, task_id, name, url, uploaded_at")
      .in("task_id", taskIds)
      .order("uploaded_at", { ascending: false });

    if (attError) throw attError;

    const files = (attachments || []).map((a: any) => {
      const task = taskMap.get(a.task_id);
      const phaseName = task ? (phaseMap.get(task.phaseId) || "General") : "General";
      return {
        id: a.id,
        name: a.name || "File",
        url: a.url || "",
        uploadedAt: a.uploaded_at || null,
        phase: phaseName,
        task: task?.name || "",
      };
    });

    return NextResponse.json({ files });
  } catch (err: any) {
    console.error("my-project-files error:", err);
    return NextResponse.json({ error: err.message || "Failed to fetch files" }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/supabaseServer";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getDefaultPhases } from "@/lib/services/taskTemplates";
import { COMPANY_ID } from "@/lib/constants";

export async function POST(req: NextRequest) {
  try {
    // Verify staff auth
    const { user, response } = await verifyAuth(req);
    if (!user) return response!;

    const data = await req.json();
    const {
      project_name, project_type, description,
      client_name, client_email, client_phone, client_city,
      carpet_area, rooms, style_preference, special_requirements,
      start_date, expected_end_date, total_amount,
      assigned_designer, assigned_to, assigned_supervisor,
      site_photo_urls = [],
    } = data;

    if (!project_name || !client_name || !project_type) {
      return NextResponse.json({ error: "project_name, client_name, and project_type are required" }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const phases   = getDefaultPhases(project_type);
    const now      = new Date().toISOString();

    // Pack extras into plan column
    const planData: Record<string, any> = {};
    if (rooms && Object.keys(rooms).length > 0) planData.rooms = rooms;
    if (style_preference)     planData.style_preference     = style_preference;
    if (special_requirements) planData.special_requirements = special_requirements;
    if (description)          planData.description          = description;
    if (assigned_supervisor)  planData.assigned_supervisor  = assigned_supervisor;

    // ── 1. Insert project ──────────────────────────────────────────────────
    const { data: row, error: projErr } = await supabase
      .from("projects")
      .insert({
        tenant_id:        COMPANY_ID,
        project_name,
        project_type,
        client_name,
        client_email:     client_email     || null,
        client_phone:     client_phone     || null,
        client_city:      client_city      || null,
        carpet_area:      carpet_area      || 0,
        total_amount:     total_amount     || 0,
        assigned_to:      assigned_to      || null,
        assigned_designer: assigned_designer || null,
        start_date:       start_date       || null,
        expected_end_date: expected_end_date || null,
        status:           "planning",
        health_status:    "on_track",
        project_progress: 0,
        plan:             Object.keys(planData).length > 0 ? JSON.stringify(planData) : null,
        created_at:       now,
        updated_at:       now,
      })
      .select("id")
      .single();

    if (projErr) throw projErr;
    const projectId = row.id;

    // ── 2. Insert phases + tasks ───────────────────────────────────────────
    for (let pi = 0; pi < phases.length; pi++) {
      const phase = phases[pi];

      const { data: phaseRow, error: phaseErr } = await supabase
        .from("project_phases")
        .insert({
          project_id: projectId,
          tenant_id:  COMPANY_ID,
          name:       phase.name,
          sort_order: phase.order,
          status:     "pending",
          created_at: now,
        })
        .select("id")
        .single();

      if (phaseErr || !phaseRow) continue;

      const taskInserts = phase.tasks.map((task) => ({
        phase_id:   phaseRow.id,
        project_id: projectId,
        tenant_id:  COMPANY_ID,
        name:       task.name,
        status:     "pending",
        progress:   0,
        created_at: now,
        updated_at: now,
      }));

      if (taskInserts.length === 0) continue;

      const { data: taskRows, error: taskErr } = await supabase
        .from("project_tasks")
        .insert(taskInserts)
        .select("id");

      // Attach site photos to first task of first phase
      if (!taskErr && taskRows && pi === 0 && site_photo_urls.length > 0) {
        const firstTaskId = taskRows[0]?.id;
        if (firstTaskId) {
          await supabase.from("task_attachments").insert(
            site_photo_urls.map((url: string) => ({
              task_id:     firstTaskId,
              tenant_id:   COMPANY_ID,
              name:        "Site photo",
              url,
              uploaded_by: user.id,
              uploaded_at: now,
            }))
          );
        }
      }
    }

    return NextResponse.json({ projectId });
  } catch (err) {
    console.error("[projects/create]", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create project" },
      { status: 500 }
    );
  }
}

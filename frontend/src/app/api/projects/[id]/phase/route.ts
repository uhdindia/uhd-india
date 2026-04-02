import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/supabaseServer";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const { phase_id, status } = await req.json();
  if (!phase_id || !status) {
    return NextResponse.json({ error: "phase_id and status are required" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { id: projectId } = await params;

  const { data: phaseRow } = await supabase
    .from("project_phases")
    .select("name")
    .eq("id", phase_id)
    .single();

  const { error } = await supabase
    .from("project_phases")
    .update({ status })
    .eq("id", phase_id);

  if (error) {
    console.error("[PATCH /api/projects/[id]/phase]", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Insert activity log entry
  try {
    await supabase.from("project_activity_log").insert({
      project_id: projectId,
      action: `Phase marked as ${status.replace(/_/g, " ")}: "${phaseRow?.name ?? "phase"}"`,
      entity_type: "phase",
      entity_id: phase_id,
      performed_by: user.id,
      performed_by_name: user.email,
      created_at: new Date().toISOString(),
    });
  } catch { /* ignore if table doesn't exist yet */ }

  return NextResponse.json({ ok: true });
}

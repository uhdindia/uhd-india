import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/supabaseServer";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const supabase = getSupabaseAdmin();
  const { id: projectId } = await params;
  const { role, userId } = await req.json();

  const now = new Date().toISOString();

  async function logRoleAssign() {
    try {
      await supabase.from("project_activity_log").insert({
        project_id: projectId,
        action: `${role.charAt(0).toUpperCase() + role.slice(1)} assigned`,
        entity_type: "project",
        entity_id: projectId,
        performed_by: user!.id,
        performed_by_name: user!.email,
        created_at: now,
      });
    } catch { /* ignore if table doesn't exist yet */ }
  }

  // Direct column map for all assignable roles
  const directCols: Record<string, string> = {
    designer:   "assigned_designer",
    manager:    "assigned_to",
    supervisor: "assigned_supervisor",
    accountant: "assigned_accountant",
  };

  if (directCols[role]) {
    const { error } = await supabase
      .from("projects")
      .update({ [directCols[role]]: userId, updated_at: now })
      .eq("id", projectId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await logRoleAssign();
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: `Unknown role: ${role}` }, { status: 400 });
}

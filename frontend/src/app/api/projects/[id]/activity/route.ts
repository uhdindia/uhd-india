import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/supabaseServer";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logActivity } from "@/lib/services/projectService";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, response } = await verifyAuth(req);
    if (!user) return response!;

    const supabase = getSupabaseAdmin();
    const { id: projectId } = await params;

    const { data, error } = await supabase
      .from("project_activity_log")
      .select("*")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      // Table may not exist yet — return empty silently
      return NextResponse.json({ entries: [] });
    }

    const entries = (data ?? []).map((row: any) => ({
      id: row.id,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      performedBy: row.performed_by,
      performedByName: row.performed_by_name,
      metadata: row.metadata,
      timestamp: row.created_at,
    }));

    return NextResponse.json({ entries });
  } catch {
    // Return empty gracefully — table may not exist in schema yet
    return NextResponse.json({ entries: [] });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await verifyAuth(req);
  if (!auth?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { id: projectId } = await params;
    const body = await req.json();
    await logActivity("", projectId, body);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true }); // Non-fatal
  }
}

import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/supabaseServer";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const { id: projectId } = await params;
  const body = await req.json();
  const { note, photo_urls, supervisor_name, issue_type, description, is_issue } = body;

  const supabase = getSupabaseAdmin();
  const action = is_issue ? "issue_report" : "site_update";

  const metadata: Record<string, any> = {};
  if (is_issue) {
    metadata.issue_type = issue_type ?? "";
    metadata.description = description ?? "";
  } else {
    if (note) metadata.note = note;
    if (photo_urls?.length) metadata.photo_urls = photo_urls;
  }

  const { error } = await supabase.from("project_activity_log").insert({
    project_id: projectId,
    action,
    entity_type: "project",
    entity_id: projectId,
    performed_by: user.id,
    performed_by_name: supervisor_name || user.email,
    metadata,
    created_at: new Date().toISOString(),
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

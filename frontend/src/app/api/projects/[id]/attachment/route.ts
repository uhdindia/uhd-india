import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/supabaseServer";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { COMPANY_ID } from "@/lib/constants";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const { task_id, name, url, uploaded_by } = await req.json();
  if (!task_id || !url) {
    return NextResponse.json({ error: "task_id and url are required" }, { status: 400 });
  }

  const { id: projectId } = await params;
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("task_attachments")
    .insert({
      task_id,
      project_id: projectId,
      tenant_id: COMPANY_ID,
      name: name || "File",
      url,
      uploaded_by: uploaded_by || user.id,
      uploaded_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (error) {
    console.error("[POST /api/projects/[id]/attachment]", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ id: data.id });
}

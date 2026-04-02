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

  const { task_id, text, author_id, author_name, is_internal } = await req.json();
  if (!task_id || !text) {
    return NextResponse.json({ error: "task_id and text are required" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("task_comments")
    .insert({
      task_id,
      tenant_id: COMPANY_ID,
      text,
      author_id: author_id || user.id,
      author_name: author_name || user.email,
      is_internal: is_internal ?? false,
      created_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (error) {
    console.error("[POST /api/projects/[id]/comment]", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ id: data.id });
}

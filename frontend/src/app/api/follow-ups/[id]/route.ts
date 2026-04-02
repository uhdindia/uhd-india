import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { verifyAuth } from "@/lib/supabaseServer";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const { id } = await params;
  try {
    const body = await req.json();
    const dbUpdates: Record<string, any> = {};
    if (body.status !== undefined) dbUpdates.status = body.status;
    if (body.outcome !== undefined) dbUpdates.notes = body.outcome;
    if (body.scheduledAt !== undefined) dbUpdates.scheduled_at = body.scheduledAt;
    if (body.notes !== undefined) dbUpdates.notes = body.notes;
    if (body.completedAt !== undefined) dbUpdates.completed_at = body.completedAt;

    if (body.status === "completed" && !dbUpdates.completed_at) {
      dbUpdates.completed_at = new Date().toISOString();
    }

    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("follow_ups").update(dbUpdates).eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message ?? "Unknown error" }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const { id } = await params;
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from("follow_ups").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}

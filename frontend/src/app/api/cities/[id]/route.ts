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
    if (body.name !== undefined) dbUpdates.name = body.name;
    if (body.enabled !== undefined) dbUpdates.is_enabled = body.enabled;
    if (body.tier !== undefined) dbUpdates.tier = body.tier;

    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("cities").update(dbUpdates).eq("id", id);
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
  const { error } = await supabase.from("cities").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}

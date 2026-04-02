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
    const row: Record<string, any> = {};
    if (body.clientName !== undefined) row.name = body.clientName;
    if (body.phone !== undefined) row.phone = body.phone;
    if (body.email !== undefined) row.email = body.email;
    if (body.status !== undefined) row.status = body.status;
    if (body.assignedTo !== undefined) row.assigned_to = body.assignedTo;

    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("consultations").update(row).eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message ?? "Unknown error" }, { status: 500 });
  }
}

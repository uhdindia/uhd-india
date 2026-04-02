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
    if (body.name !== undefined) row.name = body.name;
    if (body.category !== undefined) row.category = body.category;
    if (body.phone !== undefined) row.phone = body.phone;
    if (body.email !== undefined) row.email = body.email;
    if (body.status !== undefined) row.status = body.status;
    if (body.notes !== undefined) row.notes = body.notes;
    if (body.gstNumber !== undefined) row.gst_number = body.gstNumber;
    if (body.address !== undefined) row.address = body.address;
    if (body.creditDays !== undefined) row.credit_days = body.creditDays;

    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("vendors").update(row).eq("id", id);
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
  const { error } = await supabase.from("vendors").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}

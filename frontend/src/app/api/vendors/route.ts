import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { verifyAuth } from "@/lib/supabaseServer";

export async function GET(req: NextRequest) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("vendors")
    .select("*")
    .order("name", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(req: NextRequest) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  try {
    const body = await req.json();
    if (!body.name?.trim()) return NextResponse.json({ error: "Name is required" }, { status: 400 });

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
    const { data, error } = await supabase.from("vendors").insert(row).select("id").single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ id: data.id }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message ?? "Unknown error" }, { status: 500 });
  }
}

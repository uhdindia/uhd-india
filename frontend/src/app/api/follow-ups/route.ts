import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { verifyAuth } from "@/lib/supabaseServer";

export async function GET(req: NextRequest) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("follow_ups")
    .select("*")
    .order("scheduled_at", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(req: NextRequest) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  try {
    const body = await req.json();
    const { leadId, type, scheduledAt, status, notes, createdBy } = body;
    if (!leadId || !scheduledAt) {
      return NextResponse.json({ error: "leadId and scheduledAt are required" }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("follow_ups")
      .insert({
        lead_id: leadId,
        type: type ?? "call",
        scheduled_at: scheduledAt,
        status: status ?? "pending",
        notes: notes ?? null,
        assigned_to: createdBy ?? null,
      })
      .select("id")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // Increment follow_up_count
    await supabase.rpc("increment_follow_up_count", { lead_id_input: leadId });

    return NextResponse.json({ id: data.id }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message ?? "Unknown error" }, { status: 500 });
  }
}

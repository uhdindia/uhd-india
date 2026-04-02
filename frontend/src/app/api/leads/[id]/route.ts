import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { verifyAuth } from "@/lib/supabaseServer";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const { id: leadId } = await params;
  try {
    const body = await req.json();
    const dbUpdates: Record<string, any> = { updated_at: new Date().toISOString() };

    if (body.stage !== undefined) dbUpdates.stage = body.stage;
    if (body.note !== undefined && body.stage) {
      // Append to timeline when stage changes
      const supabase = getSupabaseAdmin();
      const { data: existing } = await supabase.from("leads").select("timeline").eq("id", leadId).single();
      const timeline: any[] = Array.isArray(existing?.timeline) ? existing.timeline : [];
      dbUpdates.timeline = [
        ...timeline,
        {
          action: "status_changed",
          summary: `Stage changed to ${body.stage}${body.note ? `: ${body.note}` : ""}`,
          timestamp: new Date().toISOString(),
          actorId: user.id,
        },
      ];
      if (body.stage === "contacted" || body.stage === "qualified") {
        dbUpdates.last_contacted_at = new Date().toISOString();
      }
      if (body.stage === "lost" && body.note) dbUpdates.lost_reason = body.note;
    }
    if (body.assignedTo !== undefined) dbUpdates.assigned_to = body.assignedTo;
    if (body.estimatedValue !== undefined) dbUpdates.total_amount = body.estimatedValue;
    if (body.notes !== undefined) dbUpdates.notes = body.notes;
    if (body.score !== undefined) dbUpdates.score = body.score;
    if (body.temperature !== undefined) dbUpdates.temperature = body.temperature;

    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("leads").update(dbUpdates).eq("id", leadId);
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
  const { id: leadId } = await params;
  const email = req.nextUrl.searchParams.get("email") ?? "";

  const supabase = getSupabaseAdmin();

  const { error: leadErr } = await supabase.from("leads").delete().eq("id", leadId);
  if (leadErr) {
    return NextResponse.json({ error: leadErr.message }, { status: 500 });
  }

  if (email) {
    const { data: estimates } = await supabase
      .from("estimates")
      .select("id, customer_info");

    const toDelete = (estimates ?? [])
      .filter((e: any) => (e.customer_info?.email ?? "").toLowerCase() === email.toLowerCase())
      .map((e: any) => e.id);

    if (toDelete.length > 0) {
      await supabase.from("estimates").delete().in("id", toDelete);
    }
  }

  return NextResponse.json({ success: true });
}

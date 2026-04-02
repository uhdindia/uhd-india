import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { verifyAuth } from "@/lib/supabaseServer";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const { id: requestId } = await params;
  const supabase = getSupabaseAdmin();

  try {
    const { data: freshRow } = await supabase
      .from("consultations")
      .select("id,name,phone,email")
      .eq("id", requestId)
      .single();

    if (!freshRow) return NextResponse.json({ error: "Consultation not found" }, { status: 404 });

    const now = new Date().toISOString();
    const { data: leadRow, error: leadError } = await supabase
      .from("leads")
      .insert({
        name: freshRow.name ?? "",
        email: freshRow.email ?? "",
        phone: freshRow.phone ?? "",
        source: "consultation",
        stage: "new",
        score: 0,
        total_amount: 0,
        follow_up_count: 0,
        created_at: now,
        updated_at: now,
      })
      .select("id")
      .single();

    if (leadError) return NextResponse.json({ error: leadError.message }, { status: 500 });

    await supabase.from("consultations").update({ status: "closed" }).eq("id", requestId);

    return NextResponse.json({ leadId: leadRow.id });
  } catch (err: any) {
    return NextResponse.json({ error: err.message ?? "Unknown error" }, { status: 500 });
  }
}

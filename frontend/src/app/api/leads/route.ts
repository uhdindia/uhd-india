import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { verifyAuth } from "@/lib/supabaseServer";
import { calculateLeadScore } from "@/lib/services/leadScoringService";

export async function POST(req: NextRequest) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  try {
    const body = await req.json();
    const { name, email, phone, city, stage, source, estimatedValue, assignedTo, estimateId, followUpCount, notes } = body;

    if (!name?.trim()) return NextResponse.json({ error: "Name is required" }, { status: 400 });

    const { score } = calculateLeadScore({
      totalAmount: estimatedValue ?? 0,
      stage: stage ?? "new",
      source: source ?? "manual",
      email: email ?? "",
      followUpCount: followUpCount ?? 0,
      createdAt: null,
      lastContactedAt: null,
    });

    const now = new Date().toISOString();
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("leads")
      .insert({
        name: name.trim(),
        email: email ?? "",
        phone: phone ?? "",
        city: city ?? null,
        stage: stage ?? "new",
        source: source ?? "manual",
        score,
        total_amount: estimatedValue ?? 0,
        estimate_id: estimateId ?? null,
        assigned_to: assignedTo ?? null,
        follow_up_count: followUpCount ?? 0,
        notes: notes ?? null,
        timeline: [],
        created_at: now,
        updated_at: now,
      })
      .select("id")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ id: data.id }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message ?? "Unknown error" }, { status: 500 });
  }
}

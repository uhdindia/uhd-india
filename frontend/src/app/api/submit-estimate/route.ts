import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rateLimit";

/**
 * POST /api/submit-estimate
 * Creates a lead and back-links it to an estimate using Supabase Admin client,
 * which uses the service role key and bypasses RLS.
 */
export async function POST(req: NextRequest) {
  try {
    const rateLimited = rateLimit(req, { max: 5, windowMs: 60_000, keyPrefix: "submit-est" });
    if (rateLimited) return rateLimited;

    const body = await req.json();
    const { estimateData, leadData } = body;
    let { estimateId } = body;

    if (!leadData) {
      return NextResponse.json({ error: "leadData is required" }, { status: 400 });
    }

    if (!leadData.name?.trim() || !leadData.phone?.trim()) {
      return NextResponse.json(
        { error: "leadData.name and leadData.phone are required" },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const now = new Date().toISOString();

    // If no estimateId provided, create the estimate first (bypasses RLS)
    if (!estimateId && estimateData) {
      const { data: estRow, error: estErr } = await supabase
        .from("estimates")
        .insert({
          tenant_id: leadData.tenant_id,
          customer_info: estimateData.customer_info,
          project_summary: estimateData.project_summary,
          total_amount: estimateData.total_amount,
          status: "pending",
          created_at: now,
          updated_at: now,
        })
        .select("id")
        .single();
      if (estErr) throw estErr;
      estimateId = estRow.id;
    }

    if (!estimateId) {
      return NextResponse.json({ error: "estimateId or estimateData required" }, { status: 400 });
    }

    // Idempotency guard: return existing leadId if already submitted
    const { data: existingEstimate } = await supabase
      .from("estimates")
      .select("id,lead_id")
      .eq("id", estimateId)
      .single();

    if (existingEstimate?.lead_id) {
      return NextResponse.json({ success: true, estimateId, leadId: existingEstimate.lead_id });
    }

    // Look up customer by phone to back-link storefront user
    let customerId: string | null = null;
    if (leadData.phone) {
      const { data: customerRows } = await supabase
        .from("customers")
        .select("id")
        .eq("phone", leadData.phone)
        .limit(1);
      customerId = customerRows?.[0]?.id ?? null;
    }

    // Create lead document
    const { data: leadRow, error: leadError } = await supabase
      .from("leads")
      .insert({
        tenant_id: leadData.tenant_id,
        estimate_id: estimateId,
        customer_id: customerId,
        name: leadData.name ?? "",
        email: leadData.email ?? "",
        phone: leadData.phone ?? "",
        city: leadData.city ?? null,
        source: "website",
        stage: "new",
        score: 0,
        total_amount: leadData.total_amount ?? 0,
        follow_up_count: 0,
        timeline: [],
        created_at: now,
        updated_at: now,
      })
      .select("id")
      .single();

    if (leadError) throw leadError;
    const leadId = leadRow.id;

    // Back-link lead to estimate
    const { error: updateError } = await supabase
      .from("estimates")
      .update({ lead_id: leadId, updated_at: now })
      .eq("id", estimateId);

    if (updateError) throw updateError;

    return NextResponse.json({ success: true, estimateId, leadId });
  } catch (err: any) {
    console.error("submit-estimate error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to create lead" },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { verifyAuth, verifyTenantAccess } from "@/lib/supabaseServer";
import { getSupabaseAdmin } from "@/lib/supabase";
import { buildContractPdf } from "@/lib/contracts/buildContractPdf";
import { rateLimit } from "@/lib/rateLimit";
import type { Contract } from "@/types/contracts";

export async function POST(req: NextRequest) {
  const rateLimitResponse = rateLimit(req, { max: 20, windowMs: 60_000, keyPrefix: "generate-pdf" });
  if (rateLimitResponse) return rateLimitResponse;

  const { user, response: authResponse } = await verifyAuth(req);
  if (authResponse) return authResponse;

  const body = await req.json();
  const { tenantId, contractId } = body as { tenantId?: string; contractId?: string };

  if (!tenantId || !contractId) {
    return NextResponse.json({ error: "tenantId and contractId are required" }, { status: 400 });
  }

  const hasAccess = await verifyTenantAccess(user!.id, tenantId, user!.email);
  if (!hasAccess) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const supabase = getSupabaseAdmin();

    // Fetch contract from Supabase
    const { data: contractData, error: fetchError } = await supabase
      .from("contracts")
      .select("*")
      .eq("id", contractId)
      .eq("tenant_id", tenantId)
      .single();

    if (fetchError || !contractData) {
      return NextResponse.json({ error: "Contract not found" }, { status: 404 });
    }

    const contract: Contract = {
      id: contractData.id,
      ...contractData,
    };

    // Build PDF
    const pdf = buildContractPdf(contract);
    const buf = Buffer.from(pdf.output("arraybuffer"));

    // Upload to Supabase Storage
    const filePath = `${tenantId}/${contractId}/contract.pdf`;
    const { error: uploadError } = await supabase.storage
      .from("contracts")
      .upload(filePath, buf, { contentType: "application/pdf", upsert: true });

    if (uploadError) throw uploadError;

    const { data: { publicUrl } } = supabase.storage.from("contracts").getPublicUrl(filePath);
    const pdfGeneratedAt = new Date().toISOString();

    await supabase
      .from("contracts")
      .update({ pdf_url: publicUrl, pdf_generated_at: pdfGeneratedAt })
      .eq("id", contractId);

    return NextResponse.json({ success: true, pdfUrl: publicUrl });
  } catch (err) {
    console.error("Error generating contract PDF:", err);
    return NextResponse.json({ error: "Failed to generate PDF" }, { status: 500 });
  }
}

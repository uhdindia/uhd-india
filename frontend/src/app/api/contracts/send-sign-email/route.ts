import { NextRequest, NextResponse } from "next/server";
import { verifyAuth, verifyTenantAccess } from "@/lib/supabaseServer";
import { getSupabaseAdmin } from "@/lib/supabase";
import { rateLimit } from "@/lib/rateLimit";
import type { Contract } from "@/types/contracts";

export async function POST(req: NextRequest) {
  const rateLimitResponse = rateLimit(req, { max: 5, windowMs: 60_000, keyPrefix: "send-sign-email" });
  if (rateLimitResponse) return rateLimitResponse;

  const { user, response: authResponse } = await verifyAuth(req);
  if (authResponse) return authResponse;

  const body = await req.json();
  const { tenantId, contractId, token } = body as {
    tenantId?: string;
    contractId?: string;
    token?: string;
  };

  if (!tenantId || !contractId || !token) {
    return NextResponse.json(
      { error: "tenantId, contractId, and token are required" },
      { status: 400 }
    );
  }

  const hasAccess = await verifyTenantAccess(user!.id, tenantId, user!.email);
  if (!hasAccess) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const supabase = getSupabaseAdmin();

    const { data: contractData, error: fetchError } = await supabase
      .from("contracts")
      .select("*")
      .eq("id", contractId)
      .eq("tenant_id", tenantId)
      .single();

    if (fetchError || !contractData) {
      return NextResponse.json({ error: "Contract not found" }, { status: 404 });
    }

    const contract = contractData as Contract & { sign_token?: string; sign_token_expiry?: string };

    if (contract.sign_token !== token) {
      return NextResponse.json({ error: "Invalid sign token" }, { status: 400 });
    }
    if (contract.sign_token_expiry && new Date(contract.sign_token_expiry) < new Date()) {
      return NextResponse.json({ error: "Sign token has expired" }, { status: 400 });
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || `https://${req.headers.get("host")}`;
    const signingUrl = `${appUrl}/sign/${token}`;

    await fetch(`${appUrl}/api/send-email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "contract_signing",
        to: contract.partyB?.email,
        partyBName: contract.partyB?.name,
        contractTitle: contract.title,
        contractNumber: contract.contractNumber,
        signingUrl,
        tenantBusinessName: contract.partyA?.name,
      }),
    });

    // Log activity
    await supabase.from("contract_activity_log").insert({
      contract_id: contractId,
      tenant_id: tenantId,
      action: "signing_email_sent",
      summary: `Signing email sent to ${contract.partyB?.email}`,
      actor_id: user!.id,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Error sending signing email:", err);
    return NextResponse.json({ error: "Failed to send signing email" }, { status: 500 });
  }
}

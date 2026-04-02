import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { verifyAuth } from "@/lib/supabaseServer";
import { COMPANY_ID } from "@/lib/constants";

export async function GET(req: NextRequest) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from("tenants")
    .select("lead_scoring_config")
    .eq("id", COMPANY_ID)
    .single();

  return NextResponse.json({ config: data?.lead_scoring_config ?? null });
}

export async function PATCH(req: NextRequest) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  try {
    const { hotAmount, warmAmount } = await req.json();
    const supabase = getSupabaseAdmin();
    await supabase
      .from("tenants")
      .update({ lead_scoring_config: { hotAmount, warmAmount } })
      .eq("id", COMPANY_ID);
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message ?? "Unknown error" }, { status: 500 });
  }
}

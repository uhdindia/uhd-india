import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { verifyAuth } from "@/lib/supabaseServer";
import { COMPANY_ID } from "@/lib/constants";

export async function GET(req: NextRequest) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("estimates")
    .select("id,customer_info,project_summary,total_amount,status,created_at,pdf_url,assigned_to,lead_id")
    .eq("tenant_id", COMPANY_ID)
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

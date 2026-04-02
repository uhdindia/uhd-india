import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { verifyAuth } from "@/lib/supabaseServer";

export async function GET(req: NextRequest) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const supabase = getSupabaseAdmin();

  const [invRes, billRes] = await Promise.all([
    supabase
      .from("invoices")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("vendor_bills")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500),
  ]);

  return NextResponse.json({
    invoices: invRes.data ?? [],
    vendorBills: billRes.data ?? [],
  });
}

import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { verifyAuth } from "@/lib/supabaseServer";
import { COMPANY_ID } from "@/lib/constants";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const { id } = await params;
  try {
    const body = await req.json();
    const dbUpdates: Record<string, any> = {};
    if (body.status !== undefined) dbUpdates.status = body.status;
    if (body.assignedTo !== undefined) dbUpdates.assigned_to = body.assignedTo;
    if (body.pdfUrl !== undefined) dbUpdates.pdf_url = body.pdfUrl;
    if (body.totalAmount !== undefined) dbUpdates.total_amount = body.totalAmount;

    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from("estimates")
      .update(dbUpdates)
      .eq("id", id)
      .eq("tenant_id", COMPANY_ID);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message ?? "Unknown error" }, { status: 500 });
  }
}

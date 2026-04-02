import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { verifyAuth } from "@/lib/supabaseServer";

/**
 * GET /api/my-invoices?tenantId=xxx
 * Returns all invoices for the authenticated customer.
 */
export async function GET(req: NextRequest) {
  const tenantId = req.nextUrl.searchParams.get("tenantId");
  if (!tenantId) {
    return NextResponse.json({ error: "tenantId is required" }, { status: 400 });
  }

  const { user, response: authError } = await verifyAuth(req);
  if (authError) return authError;

  const email = user!.email?.toLowerCase();
  if (!email) {
    return NextResponse.json({ error: "Token missing email claim" }, { status: 401 });
  }

  try {
    const { data: invoices, error } = await getSupabaseAdmin()
      .from("invoices")
      .select("id,invoice_number,amount,paid_amount,due_date,status,description,created_at,project_id,client_id")
      .eq("tenant_id", tenantId)
      .eq("client_id", user!.id)
      .order("created_at", { ascending: false });

    if (error) throw error;

    const result = (invoices || []).map((inv: any) => ({
      id: inv.id,
      invoiceNumber: inv.invoice_number || "",
      amount: inv.amount || 0,
      paidAmount: inv.paid_amount || 0,
      dueDate: inv.due_date || null,
      status: inv.status || "draft",
      description: inv.description || "",
      createdAt: inv.created_at || null,
      projectId: inv.project_id || "",
    }));

    return NextResponse.json({ invoices: result });
  } catch (err: any) {
    console.error("my-invoices error:", err);
    return NextResponse.json({ error: err.message || "Failed to fetch invoices" }, { status: 500 });
  }
}

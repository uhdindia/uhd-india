import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = getSupabaseAdmin();

  const [invRes, billRes] = await Promise.all([
    supabase
      .from("invoices")
      .select("amount,paid_amount")
      .eq("project_id", id),
    supabase
      .from("vendor_bills")
      .select("amount,paid_amount")
      .eq("project_id", id),
  ]);

  const invoices = invRes.data ?? [];
  const bills = billRes.data ?? [];

  const totalInvoiced = invoices.reduce((s: number, r: any) => s + (Number(r.amount) || 0), 0);
  const totalReceived = invoices.reduce((s: number, r: any) => s + (Number(r.paid_amount) || 0), 0);
  const totalVendorBills = bills.reduce((s: number, r: any) => s + (Number(r.amount) || 0), 0);
  const totalPaidToVendors = bills.reduce((s: number, r: any) => s + (Number(r.paid_amount) || 0), 0);

  return NextResponse.json({
    totalInvoiced,
    totalReceived,
    outstanding: totalInvoiced - totalReceived,
    totalVendorBills,
    totalPaidToVendors,
  });
}

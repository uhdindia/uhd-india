import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const start = searchParams.get("start");
  const end   = searchParams.get("end");

  const supabase = getSupabaseAdmin();

  const [leadsRes, projectsRes, invoicesRes, billsRes, empRes] = await Promise.all([
    // ALL leads — no date filter, always show full pipeline
    supabase
      .from("leads")
      .select("id,stage,temperature,score,total_amount,assigned_to,created_at,source")
      .order("created_at", { ascending: false })
      .limit(2000),

    // ALL projects — current state
    supabase
      .from("projects")
      .select("id,project_name,status,health_status,total_amount,project_progress,assigned_to,start_date,expected_end_date,created_at")
      .order("created_at", { ascending: false })
      .limit(2000),

    // Invoices — date-filtered if range provided
    (() => {
      let q = supabase
        .from("invoices")
        .select("id,invoice_number,client_name,amount,paid_amount,status,due_date,created_at")
        .order("created_at", { ascending: false })
        .limit(2000);
      if (start && end) q = (q as any).gte("created_at", start).lte("created_at", end);
      return q;
    })(),

    // Vendor bills — date-filtered if range provided
    (() => {
      let q = supabase
        .from("vendor_bills")
        .select("id,vendor_name,amount,paid_amount,status,due_date,created_at")
        .order("created_at", { ascending: false })
        .limit(2000);
      if (start && end) q = (q as any).gte("created_at", start).lte("created_at", end);
      return q;
    })(),

    // ALL employees
    supabase
      .from("employees")
      .select("id,name,email,roles,is_active")
      .limit(500),
  ]);

  // Log any query errors server-side to help debug
  if (leadsRes.error)    console.error("[analytics] leads error:",    leadsRes.error.message);
  if (projectsRes.error) console.error("[analytics] projects error:", projectsRes.error.message);
  if (invoicesRes.error) console.error("[analytics] invoices error:", invoicesRes.error.message);
  if (billsRes.error)    console.error("[analytics] bills error:",    billsRes.error.message);
  if (empRes.error)      console.error("[analytics] employees error:", empRes.error.message);

  return NextResponse.json({
    leads:       leadsRes.data    ?? [],
    projects:    projectsRes.data ?? [],
    invoices:    invoicesRes.data ?? [],
    vendorBills: billsRes.data    ?? [],
    employees:   empRes.data      ?? [],
    _debug: {
      leadsCount:    leadsRes.data?.length    ?? 0,
      projectsCount: projectsRes.data?.length ?? 0,
      invoicesCount: invoicesRes.data?.length ?? 0,
      billsCount:    billsRes.data?.length    ?? 0,
      empCount:      empRes.data?.length      ?? 0,
      errors: [
        leadsRes.error?.message,
        projectsRes.error?.message,
        invoicesRes.error?.message,
        billsRes.error?.message,
        empRes.error?.message,
      ].filter(Boolean),
    },
  });
}

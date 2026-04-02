import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/supabaseServer";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const supabase = getSupabaseAdmin();

  const { data: emp, error: empErr } = await supabase
    .from("employees")
    .select("id, roles")
    .eq("auth_uid", user.id)
    .single();

  if (empErr || !emp) {
    return NextResponse.json({ error: "Employee not found" }, { status: 404 });
  }

  const roles: string[] = emp.roles ?? [];
  const isPrivileged = roles.includes("accountant") || roles.includes("admin") || roles.includes("owner");
  if (!isPrivileged) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  // Projects assigned to this accountant (full client details)
  const { data: assignedProjects } = await supabase
    .from("projects")
    .select("id,project_name,client_name,client_email,client_phone,client_city,project_type,status,total_amount,start_date,expected_end_date,health_status,project_progress,created_at")
    .eq("assigned_accountant", emp.id)
    .order("created_at", { ascending: false });

  const [invRes, billRes] = await Promise.all([
    supabase
      .from("invoices")
      .select("id,project_id,status,amount,paid_amount,due_date,client_name,invoice_number,created_at")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("vendor_bills")
      .select("id,project_id,status,amount,paid_amount,due_date,vendor_name,created_at")
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  const now = Date.now();

  // Batch-fetch project names for all referenced projects
  const rawInvProjectIds = (invRes.data ?? []).map((r: any) => r.project_id).filter(Boolean);
  const rawBillProjectIds = (billRes.data ?? []).map((r: any) => r.project_id).filter(Boolean);
  const allProjectIds = [...new Set([...rawInvProjectIds, ...rawBillProjectIds])];
  const projectNameMap: Record<string, string> = {};
  if (allProjectIds.length > 0) {
    const { data: projs } = await supabase
      .from("projects")
      .select("id, project_name, client_name")
      .in("id", allProjectIds);
    (projs ?? []).forEach((p: any) => {
      projectNameMap[p.id] = p.project_name || p.client_name || "—";
    });
  }

  const invoices = (invRes.data ?? []).map((r: any) => {
    const total = Number(r.amount) || 0;
    const paid = Number(r.paid_amount) || 0;
    const outstanding = Math.max(0, total - paid);
    const dueDateMs = r.due_date ? new Date(r.due_date).getTime() : null;
    const isOverdue = dueDateMs && dueDateMs < now && paid < total && r.status !== "paid";
    return {
      id: r.id,
      projectId: r.project_id ?? "",
      projectName: projectNameMap[r.project_id] ?? "—",
      clientName: r.client_name ?? "—",
      invoiceNumber: r.invoice_number ?? "—",
      amount: total,
      paidAmount: paid,
      outstanding,
      status: isOverdue ? "overdue" : (r.status ?? "draft"),
      dueDate: r.due_date ?? null,
      createdAt: r.created_at ?? null,
    };
  });

  const vendorBills = (billRes.data ?? []).map((r: any) => {
    const total = Number(r.amount) || 0;
    const paid = Number(r.paid_amount) || 0;
    const outstanding = Math.max(0, total - paid);
    const dueDateMs = r.due_date ? new Date(r.due_date).getTime() : null;
    const isOverdue = dueDateMs && dueDateMs < now && paid < total && r.status !== "paid";
    return {
      id: r.id,
      projectId: r.project_id ?? "",
      projectName: projectNameMap[r.project_id] ?? "—",
      vendorName: r.vendor_name ?? "—",
      amount: total,
      paidAmount: paid,
      outstanding,
      status: isOverdue ? "overdue" : (r.status ?? "draft"),
      dueDate: r.due_date ?? null,
      createdAt: r.created_at ?? null,
    };
  });

  const stats = {
    totalReceivable: invoices.reduce((s, i) => s + i.outstanding, 0),
    overdueReceivable: invoices.filter(i => i.status === "overdue").reduce((s, i) => s + i.outstanding, 0),
    totalPayable: vendorBills.reduce((s, b) => s + b.outstanding, 0),
    overduePayable: vendorBills.filter(b => b.status === "overdue").reduce((s, b) => s + b.outstanding, 0),
    netPosition: invoices.reduce((s, i) => s + i.outstanding, 0) - vendorBills.reduce((s, b) => s + b.outstanding, 0),
  };

  const projects = (assignedProjects ?? []).map((p: any) => ({
    id: p.id,
    name: p.project_name ?? "Unnamed",
    clientName: p.client_name ?? "—",
    clientEmail: p.client_email ?? null,
    clientPhone: p.client_phone ?? null,
    clientCity: p.client_city ?? null,
    projectType: p.project_type ?? null,
    status: p.status ?? "planning",
    budget: Number(p.total_amount) || 0,
    startDate: p.start_date ?? null,
    endDate: p.expected_end_date ?? null,
    healthStatus: p.health_status ?? "on_track",
    progress: Number(p.project_progress) || 0,
    createdAt: p.created_at ?? null,
  }));

  return NextResponse.json({ invoices, vendorBills, stats, projects });
}

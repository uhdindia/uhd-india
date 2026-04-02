import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/supabaseServer";
import { getSupabaseAdmin } from "@/lib/supabase/server";

async function checkRole(userId: string) {
  const supabase = getSupabaseAdmin();
  const { data: emp } = await supabase
    .from("employees").select("roles").eq("auth_uid", userId).single();
  const roles: string[] = emp?.roles ?? [];
  return roles.includes("accountant") || roles.includes("admin") || roles.includes("owner");
}

export async function POST(req: NextRequest) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;
  if (!(await checkRole(user.id)))
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  const body = await req.json();
  const { project_id, client_name, invoice_number, amount, due_date, description } = body;

  if (!project_id || !client_name || !amount || !due_date) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const invNum = invoice_number || `INV-${Date.now()}`;

  const { data, error } = await supabase.from("invoices").insert({
    project_id,
    client_id: client_name,
    client_name,
    invoice_number: invNum,
    amount: Number(amount),
    due_date,
    description: description || null,
    status: "draft",
    paid_amount: 0,
  }).select().single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, invoice: data });
}

export async function DELETE(req: NextRequest) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;
  if (!(await checkRole(user.id)))
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from("invoices").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

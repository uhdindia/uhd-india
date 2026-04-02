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
  const { project_id, vendor_name, amount, due_date, category, description } = body;

  if (!project_id || !vendor_name || !amount || !due_date) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.from("vendor_bills").insert({
    project_id,
    vendor_name,
    amount: Number(amount),
    due_date,
    category: category || "Other",
    description: description || null,
    status: "pending",
    paid_amount: 0,
  }).select().single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, bill: data });
}

export async function DELETE(req: NextRequest) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;
  if (!(await checkRole(user.id)))
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from("vendor_bills").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

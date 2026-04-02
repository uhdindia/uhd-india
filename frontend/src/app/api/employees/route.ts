import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { verifyAuth } from "@/lib/supabaseServer";

export async function GET(req: NextRequest) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("employees")
    .select("id, name, roles, is_active")
    .eq("is_active", true)
    .order("name");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ employees: data ?? [] });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { tenantId, name, email, phone, area, role, roles } = body;

    if (!tenantId || !name || !email) {
      return NextResponse.json({ error: "tenantId, name, email required" }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();

    // Check for duplicate email in this tenant
    const { data: existing } = await supabase
      .from("employees")
      .select("id")
      .eq("tenant_id", tenantId)
      .eq("email", email)
      .maybeSingle();

    if (existing) {
      return NextResponse.json({ error: "An employee with this email already exists" }, { status: 409 });
    }

    const { data: inserted, error } = await supabase
      .from("employees")
      .insert({
        tenant_id: tenantId,
        name,
        email,
        phone: phone || "",
        area: area || "",
        role: role || (roles?.[0]) || "designer",
        roles: roles ?? [],
        is_active: true,
      })
      .select("id")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ id: inserted.id }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message ?? "Unknown error" }, { status: 500 });
  }
}

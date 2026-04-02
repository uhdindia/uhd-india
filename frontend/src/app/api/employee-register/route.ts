import { NextRequest, NextResponse } from "next/server";
import { verifyAuth, verifyTenantAccess } from "@/lib/supabaseServer";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rateLimit";

export async function POST(req: NextRequest) {
  try {
    const rateLimited = rateLimit(req, { max: 5, windowMs: 60_000, keyPrefix: "emp-reg" });
    if (rateLimited) return rateLimited;

    const { user: authUser, response: authResponse } = await verifyAuth(req);
    if (authResponse) return authResponse;

    const { tenantId, name, email, phone, area, password } = await req.json();

    if (!tenantId || !name || !email || !password) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const hasAccess = await verifyTenantAccess(authUser!.id, tenantId);
    if (!hasAccess) {
      return NextResponse.json({ error: "Forbidden: not a member of this tenant" }, { status: 403 });
    }

    const adminClient = getSupabaseAdmin();

    // Check if email already exists in this tenant's employees
    const { data: existingEmp } = await adminClient
      .from("employees")
      .select("id")
      .eq("tenant_id", tenantId)
      .eq("email", email)
      .maybeSingle();

    if (existingEmp) {
      return NextResponse.json(
        { error: "A team member with this email is already registered under this designer." },
        { status: 409 }
      );
    }

    // Create Supabase Auth account
    const { data: authData, error: createError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: name },
    });

    if (createError) {
      return NextResponse.json({ error: createError.message || "Failed to create auth account" }, { status: 400 });
    }

    const uid = authData.user.id;

    // Create user profile
    const { error: userError } = await adminClient.from("users").upsert({
      id: uid,
      email,
      name,
      phone: phone || null,
      role: "customer",
      tenant_id: tenantId,
    });

    if (userError) {
      await adminClient.auth.admin.deleteUser(uid);
      return NextResponse.json({ error: "Failed to create user profile" }, { status: 500 });
    }

    // Create employee record
    const { data: empData, error: empError } = await adminClient.from("employees").insert({
      tenant_id: tenantId,
      auth_uid: uid,
      name,
      email,
      phone: phone || null,
      area: area || null,
      total_work: 0,
      current_work: "None",
      upcoming_work: "None",
      is_active: true,
      role: "designer",
    }).select("id").single();

    if (empError) {
      await adminClient.from("users").delete().eq("id", uid);
      await adminClient.auth.admin.deleteUser(uid);
      return NextResponse.json({ error: "Failed to create team member record" }, { status: 500 });
    }

    return NextResponse.json({ success: true, employeeId: empData.id, authUid: uid });
  } catch (error: any) {
    console.error("Employee registration error:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}

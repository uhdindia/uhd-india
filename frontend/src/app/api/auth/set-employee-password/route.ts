import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { verifyAuth } from "@/lib/supabaseServer";
import { rateLimit } from "@/lib/rateLimit";

const COMPANY_ID = process.env.NEXT_PUBLIC_COMPANY_ID || "00000000-0000-0000-0000-000000000001";

/**
 * POST /api/auth/set-employee-password
 * Admin sets or resets a password for an employee.
 */
export async function POST(req: NextRequest) {
  try {
    const rateLimited = rateLimit(req, { max: 5, windowMs: 60_000, keyPrefix: "set-emp-pwd" });
    if (rateLimited) return rateLimited;

    const { response: authError } = await verifyAuth(req);
    if (authError) return authError;

    const { tenantId, email, password } = await req.json();

    if (!tenantId || !email || !password) {
      return NextResponse.json({ error: "tenantId, email and password are required" }, { status: 400 });
    }
    if (password.length < 6) {
      return NextResponse.json({ error: "Password must be at least 6 characters" }, { status: 400 });
    }
    if (tenantId !== COMPANY_ID) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const adminClient = getSupabaseAdmin();

    // Get employee display name
    const { data: empRecord } = await adminClient
      .from("employees")
      .select("id,name,auth_uid")
      .eq("tenant_id", tenantId)
      .eq("email", email)
      .maybeSingle();

    const displayName = empRecord?.name || email.split("@")[0];

    // Find or create Supabase Auth user
    const { data: { users: allUsers } } = await adminClient.auth.admin.listUsers({ perPage: 1000 });
    const existingAuthUser = allUsers.find((u) => u.email?.toLowerCase() === email.toLowerCase());

    let uid: string;
    let created = false;

    if (existingAuthUser) {
      await adminClient.auth.admin.updateUserById(existingAuthUser.id, { password });
      uid = existingAuthUser.id;
    } else {
      const { data: newUser, error: createError } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: displayName },
      });
      if (createError) throw createError;
      uid = newUser.user.id;
      created = true;
    }

    // Update employee record with auth_uid
    if (empRecord) {
      await adminClient
        .from("employees")
        .update({ auth_uid: uid, is_active: true })
        .eq("id", empRecord.id);
    }

    // Upsert users table
    await adminClient.from("users").upsert({
      id: uid,
      email,
      name: displayName,
      role: "customer",
      tenant_id: tenantId,
    }, { onConflict: "id" });

    return NextResponse.json({ success: true, uid, created });
  } catch (err: any) {
    console.error("set-employee-password error:", err);
    return NextResponse.json({ error: err.message || "Failed to update password" }, { status: 500 });
  }
}

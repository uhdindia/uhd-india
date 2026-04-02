import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rateLimit";

/**
 * POST /api/auth/employee-login
 * Client signs in via Supabase Auth, passes the access_token here.
 * Server verifies the token, finds the matching employee record, returns session.
 */
export async function POST(req: NextRequest) {
  try {
    const rateLimited = rateLimit(req, { max: 10, windowMs: 60_000, keyPrefix: "emp-login" });
    if (rateLimited) return rateLimited;

    const { access_token } = await req.json();
    if (!access_token) {
      return NextResponse.json({ error: "access_token is required" }, { status: 400 });
    }

    const adminClient = getSupabaseAdmin();

    // 1. Verify the token
    const { data: { user }, error: tokenError } = await adminClient.auth.getUser(access_token);
    if (tokenError || !user) {
      return NextResponse.json({ error: "Invalid or expired token." }, { status: 401 });
    }

    const uid = user.id;
    const email = user.email || "";

    // 2. Find employee by auth_uid OR email
    const { data: emp } = await adminClient
      .from("employees")
      .select("id,name,email,area,phone,role,roles,tenant_id,total_work,current_work,auth_uid,is_active")
      .or(`auth_uid.eq.${uid},email.eq.${email}`)
      .eq("is_active", true)
      .limit(1)
      .maybeSingle();

    if (!emp) {
      return NextResponse.json({ error: "No active employee account found." }, { status: 404 });
    }

    // 3. Backfill auth_uid if missing
    if (!emp.auth_uid) {
      void adminClient.from("employees").update({ auth_uid: uid }).eq("id", emp.id);
    }

    // 4. Ensure users table has tenant_id + role
    await adminClient.from("users").upsert({
      id: uid,
      email,
      role: "customer", // keep as customer, role resolved via employees table
      tenant_id: emp.tenant_id,
    }, { onConflict: "id", ignoreDuplicates: false });

    const employee = {
      id: emp.id,
      name: emp.name || email.split("@")[0],
      email: emp.email || email,
      area: emp.area || "",
      phone: emp.phone || "",
      role: emp.role || "designer",
      roles: emp.roles?.length ? emp.roles : [emp.role || "designer"],
      tenantId: emp.tenant_id,
      totalWork: emp.total_work || 0,
      currentWork: emp.current_work || "None",
    };

    const res = NextResponse.json({ employee });
    res.cookies.set("uhd_session", "1", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7,
      path: "/",
    });
    return res;
  } catch (err: any) {
    console.error("employee-login error:", err);
    return NextResponse.json({ error: err.message || "Login failed" }, { status: 500 });
  }
}

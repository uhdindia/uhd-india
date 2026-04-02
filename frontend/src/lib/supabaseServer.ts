import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "./supabase/server";

export async function verifyAuth(req: NextRequest) {
  const token = req.headers.get("authorization")?.replace("Bearer ", "");
  if (!token) {
    return { user: null, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  const { data: { user }, error } = await getSupabaseAdmin().auth.getUser(token);
  if (error || !user) {
    return { user: null, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  return { user: { id: user.id, email: user.email! }, response: null };
}

export async function verifyTenantAccess(userId: string, tenantId: string, email?: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();

  // Check if tenant owner
  const { data: tenant } = await supabase
    .from("tenants")
    .select("id")
    .eq("id", tenantId)
    .eq("owner_uid", userId)
    .maybeSingle();
  if (tenant) return true;

  // Check if admin/owner role in users table
  const { data: userRecord } = await supabase
    .from("users")
    .select("role")
    .eq("id", userId)
    .maybeSingle();
  if (userRecord && ["admin", "owner"].includes(userRecord.role)) return true;

  // Check if active employee by auth_uid
  const { data: emp } = await supabase
    .from("employees")
    .select("id")
    .eq("tenant_id", tenantId)
    .eq("auth_uid", userId)
    .eq("is_active", true)
    .maybeSingle();
  if (emp) return true;

  // Fallback: check by email
  if (email) {
    const { data: empByEmail } = await supabase
      .from("employees")
      .select("id")
      .eq("tenant_id", tenantId)
      .eq("email", email)
      .eq("is_active", true)
      .maybeSingle();
    if (empByEmail) return true;
  }

  return false;
}

export function verifyCronSecret(req: NextRequest): boolean {
  const secret = req.headers.get("x-cron-secret");
  return !!process.env.CRON_SECRET && secret === process.env.CRON_SECRET;
}

import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { verifyAuth } from "@/lib/supabaseServer";
import { rateLimit } from "@/lib/rateLimit";

/**
 * POST /api/auth/create-tenant
 * Called by signup/page.tsx after Supabase Auth user is created.
 * Creates the tenant record and links the user as owner.
 */
export async function POST(req: NextRequest) {
  try {
    const rateLimited = rateLimit(req, { max: 5, windowMs: 60_000, keyPrefix: "create-tenant" });
    if (rateLimited) return rateLimited;

    const { user, response: authError } = await verifyAuth(req);
    if (authError) return authError;

    const { uid, name, email, phone, businessName, slug } = await req.json();

    if (!uid || !name || !email || !businessName || !slug) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    // Verify the token uid matches the body uid
    if (user!.id !== uid) {
      return NextResponse.json({ error: "Token mismatch" }, { status: 403 });
    }

    const adminClient = getSupabaseAdmin();

    // Check slug uniqueness
    const { data: existing } = await adminClient
      .from("tenants")
      .select("id")
      .eq("store_id", slug)
      .maybeSingle();

    if (existing) {
      return NextResponse.json({ error: "slug_taken" }, { status: 409 });
    }

    // Insert tenant
    const { data: tenant, error: tenantError } = await adminClient
      .from("tenants")
      .insert({
        owner_uid: uid,
        name,
        email: email.trim().toLowerCase(),
        phone: phone || null,
        business_name: businessName,
        store_id: slug,
        status: "pending",
      })
      .select("id")
      .single();

    if (tenantError) throw tenantError;

    const tenantId = tenant.id;

    // Upsert user record as admin
    await adminClient.from("users").upsert({
      id: uid,
      email: email.trim().toLowerCase(),
      name,
      phone: phone || null,
      role: "admin",
      tenant_id: tenantId,
    }, { onConflict: "id" });

    return NextResponse.json({ success: true, tenantId });
  } catch (err: any) {
    console.error("create-tenant error:", err);
    return NextResponse.json({ error: err.message || "Failed to create tenant" }, { status: 500 });
  }
}

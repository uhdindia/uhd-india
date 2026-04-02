import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  try {
    const { tenantId, projectId, clientEmail, clientName } = await req.json();

    if (!tenantId || !projectId || !clientEmail) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const adminClient = getSupabaseAdmin();

    // Find or create Supabase Auth user
    const { data: { users: allUsers } } = await adminClient.auth.admin.listUsers({ perPage: 1000 });
    const existing = allUsers.find((u) => u.email?.toLowerCase() === clientEmail.toLowerCase());

    let uid: string;
    let isNew = false;
    let tempPassword: string | null = null;

    if (existing) {
      uid = existing.id;
      // User exists — they can use password reset
    } else {
      tempPassword = Math.random().toString(36).slice(-8) + "X1!";
      const { data: newUser, error: createError } = await adminClient.auth.admin.createUser({
        email: clientEmail,
        password: tempPassword,
        email_confirm: false,
        user_metadata: { full_name: clientName || clientEmail },
      });
      if (createError) throw createError;
      uid = newUser.user.id;
      isNew = true;

      // Insert into users + customers tables
      const now = new Date().toISOString();
      await adminClient.from("users").upsert({ id: uid, email: clientEmail, name: clientName || clientEmail, role: "customer" });
      await adminClient.from("customers").upsert({ id: uid, email: clientEmail, display_name: clientName || clientEmail, last_login: now });
    }

    // Update project with client_access_email
    await adminClient
      .from("projects")
      .update({ client_email: clientEmail, updated_at: new Date().toISOString() })
      .eq("id", projectId)
      .eq("tenant_id", tenantId);

    return NextResponse.json({ success: true, uid, isNew, tempPassword });
  } catch (err) {
    console.error("Error creating client account:", err);
    return NextResponse.json({ error: "Failed to create client account" }, { status: 500 });
  }
}

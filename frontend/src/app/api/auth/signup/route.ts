import { NextRequest, NextResponse } from "next/server";
import { getSupabase, getSupabaseAdmin } from "@/lib/supabase";
import { rateLimit } from "@/lib/rateLimit";

export async function POST(req: NextRequest) {
  try {
    const rateLimited = rateLimit(req, { max: 5, windowMs: 60_000, keyPrefix: "auth-signup" });
    if (rateLimited) return rateLimited;

    const { name, email, phone, password } = await req.json();

    if (!name?.trim()) return NextResponse.json({ error: "Name is required" }, { status: 400 });
    if (!email?.includes("@")) return NextResponse.json({ error: "Valid email is required" }, { status: 400 });
    if (!phone || String(phone).replace(/\D/g, "").length !== 10) {
      return NextResponse.json({ error: "Valid 10-digit phone is required" }, { status: 400 });
    }
    if (!password || password.length < 6) {
      return NextResponse.json({ error: "Password must be at least 6 characters" }, { status: 400 });
    }

    const cleanPhone = String(phone).replace(/\D/g, "");
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();
    const now = new Date().toISOString();

    // Create user via Supabase Admin (email auto-confirmed)
    const adminClient = getSupabaseAdmin();
    const { data: authData, error: createError } = await adminClient.auth.admin.createUser({
      email: cleanEmail,
      password,
      email_confirm: true,
      user_metadata: { full_name: cleanName },
    });

    if (createError) {
      if (createError.message?.includes("already registered") || createError.message?.includes("already exists")) {
        return NextResponse.json({ error: "email_in_use" }, { status: 409 });
      }
      throw createError;
    }

    const uid = authData.user.id;

    // Insert into users table
    await adminClient.from("users").upsert({
      id: uid,
      email: cleanEmail,
      name: cleanName,
      phone: cleanPhone,
      role: "customer",
      last_login: now,
    });

    // Insert into customers table
    await adminClient.from("customers").upsert({
      id: uid,
      email: cleanEmail,
      display_name: cleanName,
      phone_number: cleanPhone,
      last_login: now,
    });

    // Sign in to get access_token
    let access_token: string | null = null;
    try {
      const { data: signInData } = await getSupabase().auth.signInWithPassword({ email: cleanEmail, password });
      access_token = signInData.session?.access_token ?? null;
    } catch { /* non-fatal */ }

    return NextResponse.json({ uid, name: cleanName, email: cleanEmail, phone: cleanPhone, access_token });
  } catch (err: any) {
    console.error("Signup error:", err);
    return NextResponse.json({ error: err.message || "Signup failed" }, { status: 500 });
  }
}

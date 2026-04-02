import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rateLimit";

export async function POST(req: NextRequest) {
  try {
    const rateLimited = rateLimit(req, { max: 10, windowMs: 60_000, keyPrefix: "auth-login" });
    if (rateLimited) return rateLimited;

    const { email, password } = await req.json();

    if (!email?.includes("@")) return NextResponse.json({ error: "Valid email is required" }, { status: 400 });
    if (!password) return NextResponse.json({ error: "Password is required" }, { status: 400 });

    const cleanEmail = email.trim().toLowerCase();
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
    if (error || !data.session) {
      const msg = error?.message || "";
      if (msg.includes("Invalid login credentials") || msg.includes("invalid")) {
        return NextResponse.json({ error: "invalid_credentials" }, { status: 401 });
      }
      return NextResponse.json({ error: "Login failed" }, { status: 401 });
    }

    const uid = data.user.id;
    const access_token = data.session.access_token;

    // Fetch user profile
    let userName = cleanEmail.split("@")[0];
    let userPhone = "";
    try {
      const { data: userData } = await supabase
        .from("users")
        .select("name,phone")
        .eq("id", uid)
        .single();
      if (userData) {
        userName = userData.name || userName;
        userPhone = userData.phone || "";
      }
    } catch { /* non-fatal */ }

    // Update last_login (fire-and-forget)
    void getSupabaseAdmin()
      .from("users")
      .update({ last_login: new Date().toISOString() })
      .eq("id", uid);

    const res = NextResponse.json({ uid, name: userName, email: cleanEmail, phone: userPhone, access_token });
    res.cookies.set("uhd_session", "1", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7,
      path: "/",
    });
    return res;
  } catch (err: any) {
    console.error("Login error:", err);
    return NextResponse.json({ error: err.message || "Login failed" }, { status: 500 });
  }
}

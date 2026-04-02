import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";

/**
 * POST /api/auth/sync-cookie
 * Called after a client-side Supabase login to set the httpOnly session cookie
 * that middleware can check without relying on localStorage.
 */
export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("Authorization");
    const access_token = authHeader?.replace("Bearer ", "").trim();
    if (!access_token) {
      return NextResponse.json({ error: "access_token required" }, { status: 400 });
    }

    // Verify token is valid
    const { data: { user }, error } = await getSupabaseAdmin().auth.getUser(access_token);
    if (error || !user) {
      return NextResponse.json({ error: "Invalid token" }, { status: 401 });
    }

    const res = NextResponse.json({ ok: true });
    res.cookies.set("uhd_session", "1", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7,
      path: "/",
    });
    return res;
  } catch (err: any) {
    console.error("sync-cookie error:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

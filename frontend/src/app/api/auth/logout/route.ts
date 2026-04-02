import { NextResponse } from "next/server";

/**
 * POST /api/auth/logout
 * Clears the httpOnly session cookie set during login.
 */
export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set("uhd_session", "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 0,
    path: "/",
  });
  return res;
}

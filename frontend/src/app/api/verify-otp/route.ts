import { NextRequest, NextResponse } from "next/server";
import { verifyOtp } from "@/lib/otpStore";
import { rateLimit } from "@/lib/rateLimit";

export async function POST(req: NextRequest) {
  try {
    const rateLimited = rateLimit(req, { max: 10, windowMs: 60_000, keyPrefix: "verify-otp" });
    if (rateLimited) return rateLimited;

    const { email, otp } = await req.json();

    if (!email || !otp) {
      return NextResponse.json({ verified: false, error: "Email and OTP are required" }, { status: 400 });
    }

    const result = verifyOtp(email, otp);

    if (!result.valid) {
      return NextResponse.json({ verified: false, error: result.error });
    }

    return NextResponse.json({ verified: true });
  } catch (err: any) {
    console.error("Verify OTP error:", err);
    return NextResponse.json({ verified: false, error: err.message || "Verification failed" }, { status: 500 });
  }
}

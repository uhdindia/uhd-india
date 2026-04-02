import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rateLimit";

// Public endpoint — no auth required (storefront contact forms)
export async function POST(req: NextRequest) {
  const rateLimited = rateLimit(req, { max: 5, windowMs: 60_000, keyPrefix: "consult-public" });
  if (rateLimited) return rateLimited;

  try {
    const { name, email, phone, message, company } = await req.json();
    if (!name?.trim()) return NextResponse.json({ error: "Name is required" }, { status: 400 });

    const supabase = getSupabaseAdmin();
    await supabase.from("consultations").insert({
      name: name.trim(),
      email: email ?? null,
      phone: phone ?? null,
      source: "website",
      message: message ?? (company ? `Company: ${company}` : "Enterprise inquiry"),
      status: "new",
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    // Non-fatal: storefront inquiries should not error visibly
    console.error("Public consultation insert failed:", err);
    return NextResponse.json({ success: true }); // Return success to not expose errors
  }
}

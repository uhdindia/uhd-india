import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/supabaseServer";
import { createInvoice } from "@/lib/services/invoiceService";

export async function POST(req: NextRequest) {
  const auth = await verifyAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const id = await createInvoice("", body);
    return NextResponse.json({ id });
  } catch (err: any) {
    console.error("POST /api/invoices error:", err);
    return NextResponse.json({ error: err.message || "Failed to create invoice" }, { status: 500 });
  }
}

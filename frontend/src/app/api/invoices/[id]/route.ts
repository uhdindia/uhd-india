import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/supabaseServer";
import { updateInvoice } from "@/lib/services/invoiceService";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await verifyAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { id } = await params;
    const body = await req.json();
    await updateInvoice("", id, body);
    return NextResponse.json({ ok: true });
  } catch (err: any) {
    console.error("PATCH /api/invoices/[id] error:", err);
    return NextResponse.json({ error: err.message || "Failed to update invoice" }, { status: 500 });
  }
}

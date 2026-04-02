import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/supabaseServer";
import { addPaymentToVendorBill } from "@/lib/services/vendorBillService";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await verifyAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { id } = await params;
    const body = await req.json();
    const { amount, paidOn, method, reference, createdBy } = body;
    await addPaymentToVendorBill("", id, {
      amount: Number(amount),
      paidOn: new Date(paidOn),
      method,
      reference,
      createdBy,
    });
    return NextResponse.json({ ok: true });
  } catch (err: any) {
    console.error("POST /api/vendor-bills/[id]/payment error:", err);
    return NextResponse.json({ error: err.message || "Failed to record vendor payment" }, { status: 500 });
  }
}

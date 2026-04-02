import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/supabaseServer";
import { createVendorBill } from "@/lib/services/vendorBillService";

export async function POST(req: NextRequest) {
  const auth = await verifyAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const id = await createVendorBill("", {
      ...body,
      dueDate: new Date(body.dueDate),
    });
    return NextResponse.json({ id });
  } catch (err: any) {
    console.error("POST /api/vendor-bills error:", err);
    return NextResponse.json({ error: err.message || "Failed to create vendor bill" }, { status: 500 });
  }
}

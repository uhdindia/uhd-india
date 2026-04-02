import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/supabaseServer";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const supabase = getSupabaseAdmin();

  // Role check
  const { data: emp } = await supabase
    .from("employees")
    .select("roles")
    .eq("auth_uid", user.id)
    .single();

  const roles: string[] = emp?.roles ?? [];
  if (!roles.includes("accountant") && !roles.includes("admin") && !roles.includes("owner")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { type, id, amount, method, reference } = await req.json();
  if (!type || !id || !amount || amount <= 0) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  const paidOn = new Date().toISOString().split("T")[0];

  if (type === "invoice") {
    // Insert payment record
    const { error: insErr } = await supabase.from("invoice_payments").insert({
      invoice_id: id,
      amount,
      paid_on: paidOn,
      method: method ?? "bank_transfer",
      reference: reference || null,
    });
    if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 });

    // Fetch current invoice to recalculate
    const { data: inv } = await supabase
      .from("invoices")
      .select("amount, paid_amount")
      .eq("id", id)
      .single();
    if (!inv) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });

    const total = Number(inv.amount) || 0;
    const newPaid = Math.min(total, (Number(inv.paid_amount) || 0) + amount);
    const newStatus = newPaid >= total ? "paid" : "partial";

    const { error: updErr } = await supabase
      .from("invoices")
      .update({ paid_amount: newPaid, status: newStatus })
      .eq("id", id);
    if (updErr) return NextResponse.json({ error: updErr.message }, { status: 500 });

    return NextResponse.json({ ok: true, newPaidAmount: newPaid, newStatus });
  }

  if (type === "bill") {
    // Insert payment record
    const { error: insErr } = await supabase.from("vendor_bill_payments").insert({
      bill_id: id,
      amount,
      paid_on: paidOn,
      method: method ?? "bank_transfer",
      reference: reference || null,
    });
    if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 });

    // Fetch current bill to recalculate
    const { data: bill } = await supabase
      .from("vendor_bills")
      .select("amount, paid_amount")
      .eq("id", id)
      .single();
    if (!bill) return NextResponse.json({ error: "Bill not found" }, { status: 404 });

    const total = Number(bill.amount) || 0;
    const newPaid = Math.min(total, (Number(bill.paid_amount) || 0) + amount);
    const newStatus = newPaid >= total ? "paid" : "partial";

    const { error: updErr } = await supabase
      .from("vendor_bills")
      .update({ paid_amount: newPaid, status: newStatus })
      .eq("id", id);
    if (updErr) return NextResponse.json({ error: updErr.message }, { status: 500 });

    return NextResponse.json({ ok: true, newPaidAmount: newPaid, newStatus });
  }

  return NextResponse.json({ error: "Invalid type" }, { status: 400 });
}

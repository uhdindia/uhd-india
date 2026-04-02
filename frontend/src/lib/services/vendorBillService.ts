import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { VendorPayment } from "@/lib/types/finance";

// Re-export all types and pure functions from shared types (no server-only dependency)
export type {
  AgingBucketLabel,
  VendorBill,
  VendorPayment,
} from "@/lib/types/finance";
export { computeAgingBucket, mapRowToVendorBill } from "@/lib/types/finance";

// ── CRUD ──────────────────────────────────────────────────────────────────────

export async function createVendorBill(
  tenantId: string,
  data: {
    projectId: string;
    vendorName: string;
    amount: number;
    dueDate: Date;
    description?: string;
  }
): Promise<string> {
  const supabase = getSupabaseAdmin();
  const now = new Date().toISOString();

  const { data: row, error } = await supabase
    .from("vendor_bills")
    .insert({
      project_id: data.projectId,
      vendor_name: data.vendorName,
      amount: data.amount,
      paid_amount: 0,
      due_date: data.dueDate instanceof Date
        ? data.dueDate.toISOString().split("T")[0]
        : data.dueDate,
      status: "draft",
      description: data.description || null,
      created_at: now,
      updated_at: now,
    })
    .select("id")
    .single();

  if (error) throw error;
  return row.id;
}

export async function updateVendorBill(
  tenantId: string,
  billId: string,
  updates: { status?: string; amount?: number; dueDate?: any; description?: string; vendorName?: string }
): Promise<void> {
  const supabase = getSupabaseAdmin();
  const dbUpdates: Record<string, any> = {
    updated_at: new Date().toISOString(),
  };

  if (updates.status !== undefined) dbUpdates.status = updates.status;
  if (updates.amount !== undefined) dbUpdates.amount = updates.amount;
  if (updates.vendorName !== undefined) dbUpdates.vendor_name = updates.vendorName;
  if (updates.description !== undefined) dbUpdates.description = updates.description;
  if (updates.dueDate !== undefined) {
    dbUpdates.due_date =
      updates.dueDate instanceof Date
        ? updates.dueDate.toISOString().split("T")[0]
        : updates.dueDate;
  }

  const { error } = await supabase
    .from("vendor_bills")
    .update(dbUpdates)
    .eq("id", billId);

  if (error) throw error;
}

export async function addPaymentToVendorBill(
  tenantId: string,
  billId: string,
  payment: {
    amount: number;
    paidOn: Date;
    method: VendorPayment["method"];
    reference?: string;
    createdBy?: string;
  }
): Promise<void> {
  const supabase = getSupabaseAdmin();

  const { data: bill, error } = await supabase
    .from("vendor_bills")
    .select("amount,paid_amount")
    .eq("id", billId)
    .single();

  if (error || !bill) throw new Error("Vendor bill not found");

  const newPaid = Number(bill.paid_amount) + payment.amount;
  if (Math.round(newPaid * 100) > Math.round(Number(bill.amount) * 100)) {
    throw new Error("Payment exceeds bill amount");
  }

  const { error: updateError } = await supabase
    .from("vendor_bills")
    .update({
      paid_amount: newPaid,
      status: newPaid >= Number(bill.amount) ? "paid" : "partial",
      updated_at: new Date().toISOString(),
    })
    .eq("id", billId);

  if (updateError) throw updateError;
}

export async function getVendorBillPayments(
  tenantId: string,
  billId: string
): Promise<VendorPayment[]> {
  return [];
}

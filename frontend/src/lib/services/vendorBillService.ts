import { getSupabaseAdmin } from "@/lib/supabase";
import type { AgingBucketLabel } from "./invoiceService";
export { computeAgingBucket } from "./invoiceService";

// ── Interfaces ────────────────────────────────────────────────────────────────

export interface VendorBill {
  id: string;
  tenantId: string;
  projectId: string;
  vendorName: string;
  amount: number;
  paidAmount: number;
  dueDate: any;
  status: "draft" | "sent" | "partial" | "paid" | "overdue";
  agingBucket?: AgingBucketLabel;
  description?: string;
  category?: string;
  projectPhaseId?: string;
  createdAt: any;
  updatedAt?: any;
  paidAt?: any;
}

export interface VendorPayment {
  id: string;
  amount: number;
  paidOn: any;
  method: "cash" | "bank_transfer" | "upi" | "cheque" | "card" | "other";
  reference?: string;
  createdBy?: string;
  createdAt: any;
}

// ── Mapper ────────────────────────────────────────────────────────────────────

export function mapRowToVendorBill(id: string, data: any): VendorBill {
  return {
    id,
    tenantId: "",
    projectId: data.project_id || data.projectId || "",
    vendorName: data.vendor_name || data.vendorName || "",
    amount: Number(data.amount) || 0,
    paidAmount: Number(data.paid_amount || data.paidAmount) || 0,
    dueDate: data.due_date || data.dueDate,
    status: data.status || "draft",
    agingBucket: "current" as AgingBucketLabel,
    description: data.description,
    category: data.category,
    projectPhaseId: data.project_phase_id || data.projectPhaseId,
    createdAt: data.created_at || data.createdAt,
    updatedAt: data.updated_at || data.updatedAt,
    paidAt: data.paid_at || data.paidAt,
  };
}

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
  updates: Partial<
    Pick<VendorBill, "status" | "amount" | "dueDate" | "description" | "vendorName">
  >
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
    .select("amount, paid_amount")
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
  // No payments subcollection in Supabase schema — payments tracked via paid_amount on bill
  return [];
}

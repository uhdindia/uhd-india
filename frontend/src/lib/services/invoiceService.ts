import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { LineItem, BankDetails, Payment } from "@/lib/types/finance";

// Re-export all types and pure functions from shared types (no server-only dependency)
export type {
  AgingBucketLabel,
  LineItem,
  BankDetails,
  Invoice,
  Payment,
} from "@/lib/types/finance";
export {
  parseDateMs,
  computeAgingBucket,
  mapRowToInvoice,
} from "@/lib/types/finance";

// ── Invoice Number Generation ─────────────────────────────────────────────────

export async function generateInvoiceNumber(tenantId: string): Promise<string> {
  const supabase = getSupabaseAdmin();
  const { count } = await supabase
    .from("invoices")
    .select("*", { count: "exact", head: true });
  const num = (count ?? 0) + 1;
  return `INV-${String(num).padStart(5, "0")}`;
}

// ── CRUD ──────────────────────────────────────────────────────────────────────

export async function createInvoice(
  tenantId: string,
  data: {
    projectId: string;
    clientId: string;
    clientEmail: string;
    clientName: string;
    clientAddress?: string;
    clientGstin?: string;
    invoiceDate?: string;
    amount: number;
    dueDate: Date | string;
    description?: string;
    lineItems?: LineItem[];
    taxType?: "cgst_sgst" | "igst";
    taxPercent?: number;
    taxAmount?: number;
    discountAmount?: number;
    notes?: string;
    bankDetails?: BankDetails;
  }
): Promise<string> {
  const supabase = getSupabaseAdmin();
  const invoiceNumber = await generateInvoiceNumber(tenantId);

  const { data: row, error } = await supabase
    .from("invoices")
    .insert({
      project_id: data.projectId || null,
      customer_id: data.clientId || null,
      invoice_number: invoiceNumber,
      client_name: data.clientName,
      amount: data.amount,
      paid_amount: 0,
      due_date:
        data.dueDate instanceof Date
          ? data.dueDate.toISOString().split("T")[0]
          : data.dueDate,
      invoice_date: data.invoiceDate || new Date().toISOString(),
      client_address: data.clientAddress || null,
      client_gstin: data.clientGstin || null,
      status: "sent",
      description: data.description || null,
      line_items: data.lineItems ?? [],
      tax_type: data.taxType ?? "cgst_sgst",
      tax_percent: data.taxPercent ?? 18,
      tax_amount: data.taxAmount ?? 0,
      discount_amount: data.discountAmount ?? 0,
      notes: data.notes || null,
      bank_details: data.bankDetails || null,
    })
    .select("id")
    .single();

  if (error) throw error;
  return row.id;
}

export async function updateInvoice(
  tenantId: string,
  invoiceId: string,
  updates: { status?: string; amount?: number; dueDate?: any; description?: string }
): Promise<void> {
  const supabase = getSupabaseAdmin();
  const dbUpdates: Record<string, any> = {
    updated_at: new Date().toISOString(),
  };

  if (updates.status !== undefined) dbUpdates.status = updates.status;
  if (updates.amount !== undefined) dbUpdates.amount = updates.amount;
  if (updates.description !== undefined) dbUpdates.description = updates.description;
  if (updates.dueDate !== undefined) {
    dbUpdates.due_date =
      updates.dueDate instanceof Date
        ? updates.dueDate.toISOString().split("T")[0]
        : updates.dueDate;
  }

  const { error } = await supabase
    .from("invoices")
    .update(dbUpdates)
    .eq("id", invoiceId);

  if (error) throw error;
}

// ── Payments ──────────────────────────────────────────────────────────────────

export async function addPaymentToInvoice(
  tenantId: string,
  invoiceId: string,
  payment: {
    amount: number;
    paidOn: Date;
    method: Payment["method"];
    reference?: string;
    createdBy?: string;
  }
): Promise<void> {
  const supabase = getSupabaseAdmin();

  const { data: inv, error } = await supabase
    .from("invoices")
    .select("amount,paid_amount")
    .eq("id", invoiceId)
    .single();

  if (error || !inv) throw new Error("Invoice not found");

  const newPaid = Number(inv.paid_amount) + payment.amount;
  if (Math.round(newPaid * 100) > Math.round(Number(inv.amount) * 100)) {
    throw new Error("Payment exceeds invoice amount");
  }

  const { error: updateError } = await supabase
    .from("invoices")
    .update({
      paid_amount: newPaid,
      status: newPaid >= Number(inv.amount) ? "paid" : "partial",
      updated_at: new Date().toISOString(),
    })
    .eq("id", invoiceId);

  if (updateError) throw updateError;
}

export async function getInvoicePayments(
  tenantId: string,
  invoiceId: string
): Promise<Payment[]> {
  return [];
}

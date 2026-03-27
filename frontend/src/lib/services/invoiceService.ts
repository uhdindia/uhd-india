import { getSupabaseAdmin } from "@/lib/supabase";

// ── Types ─────────────────────────────────────────────────────────────────────

export type AgingBucketLabel = "current" | "31-60" | "61-90" | "90+";

export interface Invoice {
  id: string;
  tenantId: string;
  projectId: string;
  clientId: string;
  clientName: string;
  invoiceNumber: string;
  amount: number;
  dueDate: any;
  status: "draft" | "sent" | "partial" | "paid" | "overdue";
  paidAmount: number;
  agingBucket: AgingBucketLabel;
  description?: string;
  createdAt: any;
  updatedAt: any;
}

export interface Payment {
  id: string;
  amount: number;
  paidOn: any;
  method: "cash" | "bank_transfer" | "upi" | "cheque" | "card" | "other";
  reference?: string;
  createdBy?: string;
  createdAt: any;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

export function parseDateMs(value: any): number {
  if (!value) return 0;
  if (typeof value === "number") return value;
  if (value?.toMillis) return value.toMillis();
  if (value?.seconds) return value.seconds * 1000;
  const d = new Date(value);
  return isNaN(d.getTime()) ? 0 : d.getTime();
}

export function computeAgingBucket(dueDateValue: any): AgingBucketLabel {
  const dueMs = parseDateMs(dueDateValue);
  if (!dueMs) return "current";
  const nowMs = Date.now();
  const diffDays = Math.floor((nowMs - dueMs) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return "current";
  if (diffDays <= 60) return "31-60";
  if (diffDays <= 90) return "61-90";
  return "90+";
}

export function mapRowToInvoice(id: string, data: any): Invoice {
  return {
    id,
    tenantId: "",
    projectId: data.project_id || data.projectId || "",
    clientId: data.customer_id || data.client_id || "",
    clientName: data.client_name || "",
    invoiceNumber: data.invoice_number || "",
    amount: Number(data.amount) || 0,
    dueDate: data.due_date || data.dueDate,
    status: data.status || "draft",
    paidAmount: Number(data.paid_amount || data.paidAmount) || 0,
    agingBucket: "current" as AgingBucketLabel,
    description: data.description,
    createdAt: data.created_at || data.createdAt,
    updatedAt: data.updated_at || data.updatedAt,
  };
}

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
    amount: number;
    dueDate: Date | string;
    description?: string;
  }
): Promise<string> {
  const supabase = getSupabaseAdmin();
  const invoiceNumber = await generateInvoiceNumber(tenantId);

  const { data: row, error } = await supabase
    .from("invoices")
    .insert({
      project_id: data.projectId,
      customer_id: data.clientId || null,
      invoice_number: invoiceNumber,
      amount: data.amount,
      paid_amount: 0,
      due_date:
        data.dueDate instanceof Date
          ? data.dueDate.toISOString().split("T")[0]
          : data.dueDate,
      status: "sent",
      description: data.description || null,
    })
    .select("id")
    .single();

  if (error) throw error;
  return row.id;
}

export async function updateInvoice(
  tenantId: string,
  invoiceId: string,
  updates: Partial<Pick<Invoice, "status" | "amount" | "dueDate" | "description">>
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
    .select("amount, paid_amount")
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
  // No payments subcollection in Supabase schema — payments tracked via paid_amount on invoice
  return [];
}

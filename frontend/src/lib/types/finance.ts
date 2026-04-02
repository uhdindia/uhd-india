// Pure types and mappers — no server imports, safe to use in client components

export type AgingBucketLabel = "current" | "31-60" | "61-90" | "90+";

export interface LineItem {
  description: string;
  qty: number;
  unit: string;
  rate: number;
  amount: number;
}

export interface BankDetails {
  bankName: string;
  accountNo: string;
  ifsc: string;
  branch: string;
  upi?: string;
}

export interface Invoice {
  id: string;
  tenantId: string;
  projectId: string;
  clientId: string;
  clientName: string;
  clientAddress?: string;
  clientGstin?: string;
  invoiceNumber: string;
  invoiceDate?: any;
  amount: number;
  dueDate: any;
  status: "draft" | "sent" | "partial" | "paid" | "overdue";
  paidAmount: number;
  agingBucket: AgingBucketLabel;
  description?: string;
  lineItems: LineItem[];
  taxType: "cgst_sgst" | "igst";
  taxPercent: number;
  taxAmount: number;
  discountAmount: number;
  notes?: string;
  bankDetails?: BankDetails;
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
    clientAddress: data.client_address || undefined,
    clientGstin: data.client_gstin || undefined,
    invoiceNumber: data.invoice_number || "",
    invoiceDate: data.invoice_date || data.created_at,
    amount: Number(data.amount) || 0,
    dueDate: data.due_date || data.dueDate,
    status: data.status || "draft",
    paidAmount: Number(data.paid_amount || data.paidAmount) || 0,
    agingBucket: "current" as AgingBucketLabel,
    description: data.description,
    lineItems: Array.isArray(data.line_items) ? data.line_items : [],
    taxType: data.tax_type || "cgst_sgst",
    taxPercent: Number(data.tax_percent) || 18,
    taxAmount: Number(data.tax_amount) || 0,
    discountAmount: Number(data.discount_amount) || 0,
    notes: data.notes || undefined,
    bankDetails: data.bank_details || undefined,
    createdAt: data.created_at || data.createdAt,
    updatedAt: data.updated_at || data.updatedAt,
  };
}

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

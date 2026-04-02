"use client";

import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase/client";
import {
  Invoice,
  VendorBill,
  Payment,
  VendorPayment,
  AgingBucketLabel,
  computeAgingBucket,
  mapRowToInvoice,
  mapRowToVendorBill,
} from "@/lib/types/finance";
import { getAuthHeaders } from "@/lib/api/_auth";

// Supabase migration: invoices in public.invoices, vendor_bills in public.vendor_bills
// tenantId param kept for backward compat but ignored internally

export type { Invoice, VendorBill, Payment, VendorPayment, AgingBucketLabel };

export interface AgingBucket {
  current: number;
  thirtyOne: number;
  sixtyOne: number;
  ninetyPlus: number;
}

export interface FinanceStats {
  totalReceivable: number;
  overdueReceivable: number;
  totalPayable: number;
  overduePayable: number;
  netPosition: number;
  receivableAging: AgingBucket;
  payableAging: AgingBucket;
}

export interface ProjectFinanceSummary {
  totalInvoiced: number;
  totalReceived: number;
  outstanding: number;
  totalVendorBills: number;
  totalPaidToVendors: number;
  remainingPayable: number;
  invoices: Invoice[];
  vendorBills: VendorBill[];
}

function parseDateMs(d: any): number | null {
  if (!d) return null;
  if (d instanceof Date) return d.getTime();
  if (typeof d === "string") {
    const ms = new Date(d).getTime();
    return isNaN(ms) ? null : ms;
  }
  if (typeof d?.toMillis === "function") return d.toMillis();
  return null;
}

function enrichOverdueStatus<T extends { id: string; status: string; paidAmount: number; amount: number; dueDate: any }>(
  items: T[],
  overdueStatus: string
): T[] {
  const now = Date.now();
  return items.map((item) => {
    if (item.paidAmount >= item.amount) return item;
    const dueDateMs = parseDateMs(item.dueDate);
    if (dueDateMs && dueDateMs < now && item.status !== "paid") {
      return { ...item, status: overdueStatus };
    }
    return item;
  });
}

function enrichAgingBucket<T extends { dueDate: any; paidAmount: number; amount: number }>(
  items: T[]
): (T & { agingBucket: AgingBucketLabel })[] {
  return items.map((item) => {
    if (item.paidAmount >= item.amount) {
      return { ...item, agingBucket: "current" as AgingBucketLabel };
    }
    return { ...item, agingBucket: computeAgingBucket(item.dueDate) };
  });
}

function computeAging(items: Array<{ amount: number; paidAmount: number; dueDate: any }>): AgingBucket {
  const bucket: AgingBucket = { current: 0, thirtyOne: 0, sixtyOne: 0, ninetyPlus: 0 };
  const now = Date.now();
  for (const item of items) {
    const outstanding = item.amount - item.paidAmount;
    if (outstanding <= 0) continue;
    const dueDateMs = parseDateMs(item.dueDate);
    if (!dueDateMs) {
      bucket.current += outstanding;
      continue;
    }
    const daysOverdue = Math.floor((now - dueDateMs) / 86400000);
    if (daysOverdue <= 30) bucket.current += outstanding;
    else if (daysOverdue <= 60) bucket.thirtyOne += outstanding;
    else if (daysOverdue <= 90) bucket.sixtyOne += outstanding;
    else bucket.ninetyPlus += outstanding;
  }
  return bucket;
}

export function useFinance(tenantId?: string | null) {
  const queryClient = useQueryClient();

  const { data: financeData, isLoading: loadingFinance } = useQuery({
    queryKey: ["finance-all"],
    queryFn: async () => {
      const { data: { session } } = await getSupabase().auth.getSession();
      const token = session?.access_token;
      const res = await fetch("/api/finance", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) return { invoices: [], vendorBills: [] };
      return res.json() as Promise<{ invoices: any[]; vendorBills: any[] }>;
    },
    staleTime: 30000,
  });

  const loading = loadingFinance;

  const invoices = useMemo(
    () => enrichAgingBucket(enrichOverdueStatus(
      (financeData?.invoices ?? []).map((row: any) => mapRowToInvoice(row.id, row)),
      "overdue"
    )),
    [financeData?.invoices]
  );

  const vendorBills = useMemo(
    () => enrichAgingBucket(enrichOverdueStatus(
      (financeData?.vendorBills ?? []).map((row: any) => mapRowToVendorBill(row.id, row)),
      "overdue"
    )),
    [financeData?.vendorBills]
  );

  const invalidate = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["finance-all"] });
  }, [queryClient]);

  const stats = useMemo<FinanceStats>(() => {
    const totalReceivable = invoices.reduce((s, i) => s + (i.amount - i.paidAmount), 0);
    const overdueReceivable = invoices
      .filter((i) => i.status === "overdue")
      .reduce((s, i) => s + (i.amount - i.paidAmount), 0);
    const totalPayable = vendorBills.reduce((s, b) => s + (b.amount - b.paidAmount), 0);
    const overduePayable = vendorBills
      .filter((b) => b.status === "overdue")
      .reduce((s, b) => s + (b.amount - b.paidAmount), 0);
    return {
      totalReceivable,
      overdueReceivable,
      totalPayable,
      overduePayable,
      netPosition: totalReceivable - totalPayable,
      receivableAging: computeAging(invoices),
      payableAging: computeAging(vendorBills),
    };
  }, [invoices, vendorBills]);

  const getProjectFinanceSummary = useCallback(
    (projectId: string): ProjectFinanceSummary => {
      const projInvoices = invoices.filter((i) => i.projectId === projectId);
      const projBills = vendorBills.filter((b) => b.projectId === projectId);
      const totalInvoiced = projInvoices.reduce((s, i) => s + i.amount, 0);
      const totalReceived = projInvoices.reduce((s, i) => s + i.paidAmount, 0);
      const totalVendorBills = projBills.reduce((s, b) => s + b.amount, 0);
      const totalPaidToVendors = projBills.reduce((s, b) => s + b.paidAmount, 0);
      return {
        totalInvoiced,
        totalReceived,
        outstanding: totalInvoiced - totalReceived,
        totalVendorBills,
        totalPaidToVendors,
        remainingPayable: totalVendorBills - totalPaidToVendors,
        invoices: projInvoices,
        vendorBills: projBills,
      };
    },
    [invoices, vendorBills]
  );

  const createInvoice = useCallback(
    async (data: {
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
      lineItems?: import("@/lib/types/finance").LineItem[];
      taxType?: "cgst_sgst" | "igst";
      taxPercent?: number;
      taxAmount?: number;
      discountAmount?: number;
      notes?: string;
      bankDetails?: import("@/lib/types/finance").BankDetails;
    }) => {
      const headers = await getAuthHeaders();
      await fetch("/api/invoices", {
        method: "POST",
        headers,
        body: JSON.stringify(data),
      });
      invalidate();
    },
    [invalidate]
  );

  const updateInvoiceStatus = useCallback(
    async (invoiceId: string, status: Invoice["status"]) => {
      const headers = await getAuthHeaders();
      await fetch(`/api/invoices/${invoiceId}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ status }),
      });
      invalidate();
    },
    [invalidate]
  );

  const recordInvoicePayment = useCallback(
    async (
      invoiceId: string,
      payment: {
        amount: number;
        paidOn: Date;
        method: Payment["method"];
        reference?: string;
        createdBy?: string;
      }
    ) => {
      const headers = await getAuthHeaders();
      await fetch(`/api/invoices/${invoiceId}/payment`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          ...payment,
          paidOn: payment.paidOn instanceof Date ? payment.paidOn.toISOString() : payment.paidOn,
        }),
      });
      invalidate();
    },
    [invalidate]
  );

  const createVendorBill = useCallback(
    async (data: {
      projectId: string;
      vendorName: string;
      amount: number;
      dueDate: Date;
      description?: string;
    }) => {
      const headers = await getAuthHeaders();
      await fetch("/api/vendor-bills", {
        method: "POST",
        headers,
        body: JSON.stringify({
          ...data,
          dueDate: data.dueDate instanceof Date ? data.dueDate.toISOString() : data.dueDate,
        }),
      });
      invalidate();
    },
    [invalidate]
  );

  const recordVendorPayment = useCallback(
    async (
      billId: string,
      payment: {
        amount: number;
        paidOn: Date;
        method: VendorPayment["method"];
        reference?: string;
        createdBy?: string;
      }
    ) => {
      const headers = await getAuthHeaders();
      await fetch(`/api/vendor-bills/${billId}/payment`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          ...payment,
          paidOn: payment.paidOn instanceof Date ? payment.paidOn.toISOString() : payment.paidOn,
        }),
      });
      invalidate();
    },
    [invalidate]
  );

  const sendPaymentReminder = useCallback(
    async (options?: { type?: "invoice" | "bill"; id?: string }) => {
      try {
        const res = await fetch("/api/payment-reminders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tenantId: tenantId ?? null,
            targetType: options?.type,
            targetId: options?.id,
          }),
        });
        return await res.json();
      } catch (error) {
        if (process.env.NODE_ENV === "development") console.error("Error sending payment reminder:", error);
        return { success: false };
      }
    },
    [tenantId]
  );

  return {
    invoices,
    vendorBills,
    stats,
    loading,
    getProjectFinanceSummary,
    createInvoice,
    updateInvoiceStatus,
    recordInvoicePayment,
    createVendorBill,
    recordVendorPayment,
    sendPaymentReminder,
  };
}

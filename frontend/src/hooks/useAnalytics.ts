"use client";

import { useMemo, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DateRange, groupByTimeBucket, groupByMonth } from "@/lib/utils/analyticsHelpers";
import { computeAgingBucket } from "@/lib/types/finance";

// -- Interfaces --

export interface SalesAnalytics {
  totalLeads: number;
  convertedLeads: number;
  conversionRate: number;
  lostLeads: number;
  temperatureDistribution: { hot: number; warm: number; cold: number };
  avgLeadScore: number;
  avgConversionTimeDays: number;
  totalPipelineValue: number;
  funnelData: Array<{ stage: string; count: number }>;
  leadsOverTime: Array<{ date: string; count: number }>;
  sourceBreakdown: Array<{ source: string; count: number }>;
}

export interface ProjectAnalytics {
  activeProjects: number;
  completedProjects: number;
  delayedProjects: number;
  onTrackPercent: number;
  avgCompletionTimeDays: number;
  totalProjectValue: number;
  stageDistribution: Array<{ status: string; count: number }>;
  healthDistribution: Array<{ health: string; count: number }>;
  avgProjectProgress: number;
}

export interface AgingBucket {
  current: number;
  thirtyOne: number;
  sixtyOne: number;
  ninetyPlus: number;
}

export interface ClientReceivable {
  client: string;
  totalInvoiced: number;
  totalReceived: number;
  outstanding: number;
  overdue: number;
  invoiceCount: number;
  lateCount: number;
}

export interface VendorPayable {
  vendor: string;
  totalBilled: number;
  totalPaid: number;
  outstanding: number;
  overdue: number;
  billCount: number;
}

export interface InvoiceDetail {
  id: string;
  invoiceNumber: string;
  client: string;
  amount: number;
  paidAmount: number;
  dueDate: string;
  status: string;
  isLate: boolean;
  receivableDays: number;
  ageing: string;
}

export interface FinancialAnalytics {
  totalInvoiced: number;
  totalReceived: number;
  outstanding: number;
  overdue: number;
  totalExpenses: number;
  totalPaidToVendors: number;
  netCashflow: number;
  collectionRate: number;
  cei: number;
  pei: number;
  avgReceivableDays: number;
  avgPayableDays: number;
  lateReceiptsCount: number;
  latePaymentsCount: number;
  revenueTrend: Array<{ month: string; invoiced: number; received: number }>;
  expenseTrend: Array<{ month: string; billed: number; paid: number }>;
  cashflowTrend: Array<{ month: string; outstanding: number; vendorDue: number }>;
  receivableAging: AgingBucket;
  payableAging: AgingBucket;
  clientBreakdown: ClientReceivable[];
  vendorBreakdown: VendorPayable[];
  invoiceDetails: InvoiceDetail[];
}

export interface EmployeeMetrics {
  id: string;
  name: string;
  role: string;
  assignedLeads: number;
  convertedLeads: number;
  conversionRate: number;
  avgResponseTimeHours: number;
  tasksCompleted: number;
  overdueTasks: number;
  activeProjects: number;
  executionCompletionPercent: number;
}

export interface AnalyticsData {
  sales: SalesAnalytics;
  projects: ProjectAnalytics;
  financial: FinancialAnalytics;
  employees: EmployeeMetrics[];
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

// -- Defaults --

const emptySales: SalesAnalytics = {
  totalLeads: 0, convertedLeads: 0, conversionRate: 0, lostLeads: 0,
  temperatureDistribution: { hot: 0, warm: 0, cold: 0 },
  avgLeadScore: 0, avgConversionTimeDays: 0, totalPipelineValue: 0,
  funnelData: [], leadsOverTime: [], sourceBreakdown: [],
};

const emptyProjects: ProjectAnalytics = {
  activeProjects: 0, completedProjects: 0, delayedProjects: 0,
  onTrackPercent: 0, avgCompletionTimeDays: 0, totalProjectValue: 0,
  stageDistribution: [], healthDistribution: [],
  avgProjectProgress: 0,
};

const emptyFinancial: FinancialAnalytics = {
  totalInvoiced: 0, totalReceived: 0, outstanding: 0, overdue: 0,
  totalExpenses: 0, totalPaidToVendors: 0, netCashflow: 0,
  collectionRate: 0, cei: 0, pei: 0,
  avgReceivableDays: 0, avgPayableDays: 0,
  lateReceiptsCount: 0, latePaymentsCount: 0,
  revenueTrend: [], expenseTrend: [], cashflowTrend: [],
  receivableAging: { current: 0, thirtyOne: 0, sixtyOne: 0, ninetyPlus: 0 },
  payableAging: { current: 0, thirtyOne: 0, sixtyOne: 0, ninetyPlus: 0 },
  clientBreakdown: [], vendorBreakdown: [], invoiceDetails: [],
};

const FUNNEL_STAGES = ["new", "contacted", "qualified", "proposal_sent", "negotiation", "won", "lost"];

function toMs(val: any): number {
  if (!val) return 0;
  if (typeof val === "string") return new Date(val).getTime();
  if (val instanceof Date) return val.getTime();
  if (typeof val?.toMillis === "function") return val.toMillis();
  return 0;
}

interface RawData {
  leads: any[];
  projects: any[];
  invoices: any[];
  vendorBills: any[];
  employees: any[];
}

interface AnalyticsRawData {
  sales: SalesAnalytics;
  projects: ProjectAnalytics;
  financial: FinancialAnalytics;
  employees: EmployeeMetrics[];
}

function compute(raw: RawData, dateRange: DateRange): AnalyticsRawData {
  const { leads, projects, invoices, vendorBills, employees: rawEmployees } = raw;

  // ── Sales ───────────────────────────────────────────────────────────────────
  const totalLeads = leads.length;
  const wonLeads = leads.filter((l) => l.stage === "won");
  const lostLeads = leads.filter((l) => l.stage === "lost");

  const avgScore = leads.length > 0
    ? leads.reduce((s: number, l: any) => s + (Number(l.score) || 0), 0) / leads.length
    : 0;

  const pipelineValue = leads
    .filter((l: any) => l.stage !== "won" && l.stage !== "lost")
    .reduce((sum: number, l: any) => sum + (Number(l.total_amount) || 0), 0);

  const temps = { hot: 0, warm: 0, cold: 0 };
  for (const l of leads) {
    const t: string = l.temperature || "cold";
    if (t === "hot") temps.hot++;
    else if (t === "warm") temps.warm++;
    else temps.cold++;
  }

  const funnelMap = new Map<string, number>();
  for (const l of leads) {
    const stage = l.stage || "new";
    funnelMap.set(stage, (funnelMap.get(stage) || 0) + 1);
  }
  const funnelData = FUNNEL_STAGES.map((stage) => ({ stage, count: funnelMap.get(stage) || 0 }));

  const sourceMap = new Map<string, number>();
  for (const l of leads) {
    const src = l.source || "direct";
    sourceMap.set(src, (sourceMap.get(src) || 0) + 1);
  }
  const sourceBreakdown = Array.from(sourceMap.entries()).map(([source, count]) => ({ source, count }));

  const leadsOverTime = groupByTimeBucket(
    leads.map((l: any) => ({ createdAt: l.created_at })),
    dateRange
  );

  const sales: SalesAnalytics = {
    totalLeads,
    convertedLeads: wonLeads.length,
    conversionRate: totalLeads > 0 ? Math.round((wonLeads.length / totalLeads) * 100) : 0,
    lostLeads: lostLeads.length,
    temperatureDistribution: temps,
    avgLeadScore: Math.round(avgScore),
    avgConversionTimeDays: 0,
    totalPipelineValue: pipelineValue,
    funnelData,
    leadsOverTime,
    sourceBreakdown,
  };

  // ── Projects ────────────────────────────────────────────────────────────────
  const activeProjects = projects.filter((p: any) => p.status === "in_progress").length;
  const completedProjects = projects.filter((p: any) => p.status === "completed").length;
  const delayedProjects = projects.filter((p: any) => p.health_status === "delayed").length;
  const onTrackCount = projects.filter((p: any) => p.health_status === "on_track").length;
  const totalProjectValue = projects.reduce((s: number, p: any) => s + (Number(p.total_amount) || 0), 0);
  const avgProgress = projects.length > 0
    ? Math.round(projects.reduce((s: number, p: any) => s + (Number(p.project_progress) || 0), 0) / projects.length)
    : 0;

  const statusMap = new Map<string, number>();
  for (const p of projects) { statusMap.set(p.status || "planning", (statusMap.get(p.status || "planning") || 0) + 1); }
  const stageDistribution = Array.from(statusMap.entries()).map(([status, count]) => ({ status, count }));

  const healthMap = new Map<string, number>();
  for (const p of projects) { healthMap.set(p.health_status || "on_track", (healthMap.get(p.health_status || "on_track") || 0) + 1); }
  const healthDistribution = Array.from(healthMap.entries()).map(([health, count]) => ({ health, count }));

  const projectsAnalytics: ProjectAnalytics = {
    activeProjects,
    completedProjects,
    delayedProjects,
    onTrackPercent: projects.length > 0 ? Math.round((onTrackCount / projects.length) * 100) : 0,
    avgCompletionTimeDays: 0,
    totalProjectValue,
    stageDistribution,
    healthDistribution,
    avgProjectProgress: avgProgress,
  };

  // ── Financial ───────────────────────────────────────────────────────────────
  const now = Date.now();

  const totalInvoiced = invoices.reduce((s: number, i: any) => s + (Number(i.amount) || 0), 0);
  const totalReceived = invoices.reduce((s: number, i: any) => s + (Number(i.paid_amount) || 0), 0);
  const outstanding = totalInvoiced - totalReceived;
  const overdueAmount = invoices
    .filter((i: any) => i.status !== "paid" && toMs(i.due_date) > 0 && toMs(i.due_date) < now)
    .reduce((s: number, i: any) => s + Math.max(0, (Number(i.amount) || 0) - (Number(i.paid_amount) || 0)), 0);

  const totalExpenses = vendorBills.reduce((s: number, b: any) => s + (Number(b.amount) || 0), 0);
  const totalPaidToVendors = vendorBills.reduce((s: number, b: any) => s + (Number(b.paid_amount) || 0), 0);

  const receivableAging: AgingBucket = { current: 0, thirtyOne: 0, sixtyOne: 0, ninetyPlus: 0 };
  for (const inv of invoices) {
    if (inv.status === "paid") continue;
    const balance = Math.max(0, (Number(inv.amount) || 0) - (Number(inv.paid_amount) || 0));
    if (balance <= 0) continue;
    const bucket = computeAgingBucket(inv.due_date);
    if (bucket === "current")   receivableAging.current   += balance;
    else if (bucket === "31-60") receivableAging.thirtyOne += balance;
    else if (bucket === "61-90") receivableAging.sixtyOne  += balance;
    else                         receivableAging.ninetyPlus += balance;
  }

  const payableAging: AgingBucket = { current: 0, thirtyOne: 0, sixtyOne: 0, ninetyPlus: 0 };
  for (const bill of vendorBills) {
    if (bill.status === "paid") continue;
    const balance = Math.max(0, (Number(bill.amount) || 0) - (Number(bill.paid_amount) || 0));
    if (balance <= 0) continue;
    const bucket = computeAgingBucket(bill.due_date);
    if (bucket === "current")   payableAging.current   += balance;
    else if (bucket === "31-60") payableAging.thirtyOne += balance;
    else if (bucket === "61-90") payableAging.sixtyOne  += balance;
    else                         payableAging.ninetyPlus += balance;
  }

  const revenueTrend = groupByMonth(
    invoices.map((i: any) => ({ createdAt: i.created_at, invoiced: Number(i.amount) || 0, received: Number(i.paid_amount) || 0 })),
    ["invoiced", "received"]
  ) as Array<{ month: string; invoiced: number; received: number }>;

  const expenseTrend = groupByMonth(
    vendorBills.map((b: any) => ({ createdAt: b.created_at, billed: Number(b.amount) || 0, paid: Number(b.paid_amount) || 0 })),
    ["billed", "paid"]
  ) as Array<{ month: string; billed: number; paid: number }>;

  // ── Calendarized cashflow trend ──────────────────────────────────────────────
  const cashflowMonthMap = new Map<string, { outstanding: number; vendorDue: number }>();
  for (const r of revenueTrend) {
    cashflowMonthMap.set(r.month, {
      outstanding: Math.max(0, r.invoiced - r.received),
      vendorDue: 0,
    });
  }
  for (const r of expenseTrend) {
    const existing = cashflowMonthMap.get(r.month) || { outstanding: 0, vendorDue: 0 };
    existing.vendorDue = Math.max(0, r.billed - r.paid);
    cashflowMonthMap.set(r.month, existing);
  }
  const cashflowTrend = Array.from(cashflowMonthMap.entries()).map(([month, vals]) => ({ month, ...vals }));

  // ── Per-client breakdown ─────────────────────────────────────────────────────
  const clientMap = new Map<string, ClientReceivable>();
  for (const inv of invoices) {
    const client = inv.client_name || "Unknown Client";
    if (!clientMap.has(client)) {
      clientMap.set(client, { client, totalInvoiced: 0, totalReceived: 0, outstanding: 0, overdue: 0, invoiceCount: 0, lateCount: 0 });
    }
    const c = clientMap.get(client)!;
    const amt = Number(inv.amount) || 0;
    const paid = Number(inv.paid_amount) || 0;
    const bal = Math.max(0, amt - paid);
    c.totalInvoiced += amt;
    c.totalReceived += paid;
    c.outstanding += bal;
    c.invoiceCount++;
    if (inv.status !== "paid" && toMs(inv.due_date) > 0 && toMs(inv.due_date) < now) {
      c.overdue += bal;
      c.lateCount++;
    }
  }
  const clientBreakdown = Array.from(clientMap.values())
    .filter((c) => c.totalInvoiced > 0)
    .sort((a, b) => b.outstanding - a.outstanding);

  // ── Per-vendor breakdown ─────────────────────────────────────────────────────
  const vendorMap = new Map<string, VendorPayable>();
  for (const bill of vendorBills) {
    const vendor = bill.vendor_name || "Unknown Vendor";
    if (!vendorMap.has(vendor)) {
      vendorMap.set(vendor, { vendor, totalBilled: 0, totalPaid: 0, outstanding: 0, overdue: 0, billCount: 0 });
    }
    const v = vendorMap.get(vendor)!;
    const amt = Number(bill.amount) || 0;
    const paid = Number(bill.paid_amount) || 0;
    const bal = Math.max(0, amt - paid);
    v.totalBilled += amt;
    v.totalPaid += paid;
    v.outstanding += bal;
    v.billCount++;
    if (bill.status !== "paid" && toMs(bill.due_date) > 0 && toMs(bill.due_date) < now) {
      v.overdue += bal;
    }
  }
  const vendorBreakdown = Array.from(vendorMap.values())
    .filter((v) => v.totalBilled > 0)
    .sort((a, b) => b.outstanding - a.outstanding);

  // ── Invoice detail rows ──────────────────────────────────────────────────────
  const invoiceDetails: InvoiceDetail[] = invoices.map((inv: any) => {
    const amt = Number(inv.amount) || 0;
    const paid = Number(inv.paid_amount) || 0;
    const dueMs = toMs(inv.due_date);
    const isLate = inv.status !== "paid" && dueMs > 0 && dueMs < now;
    const daysPastDue = dueMs > 0 && dueMs < now ? Math.floor((now - dueMs) / 86400000) : 0;
    let ageing = "Current";
    if (daysPastDue > 90) ageing = "90+ days";
    else if (daysPastDue > 60) ageing = "61-90 days";
    else if (daysPastDue > 30) ageing = "31-60 days";
    else if (daysPastDue > 0) ageing = "1-30 days";
    return {
      id: inv.id,
      invoiceNumber: inv.invoice_number || `INV-${String(inv.id).slice(0, 6)}`,
      client: inv.client_name || "Unknown",
      amount: amt,
      paidAmount: paid,
      dueDate: inv.due_date || "",
      status: inv.status || "pending",
      isLate,
      receivableDays: daysPastDue,
      ageing,
    };
  }).sort((a: InvoiceDetail, b: InvoiceDetail) => (b.isLate ? 1 : 0) - (a.isLate ? 1 : 0));

  // ── AR/AP metrics ────────────────────────────────────────────────────────────
  const lateReceiptsCount = invoiceDetails.filter((i) => i.isLate).length;
  const lateDays = invoiceDetails.filter((i) => i.isLate && i.receivableDays > 0).map((i) => i.receivableDays);
  const avgReceivableDays = lateDays.length > 0 ? Math.round(lateDays.reduce((s, d) => s + d, 0) / lateDays.length) : 0;

  const lateBills = vendorBills.filter((b: any) => b.status !== "paid" && toMs(b.due_date) > 0 && toMs(b.due_date) < now);
  const latePaymentsCount = lateBills.length;
  const lateBillDays = lateBills.map((b: any) => Math.floor((now - toMs(b.due_date)) / 86400000));
  const avgPayableDays = lateBillDays.length > 0
    ? Math.round(lateBillDays.reduce((s: number, d: number) => s + d, 0) / lateBillDays.length)
    : 0;

  const cei = totalInvoiced > 0 ? Math.round((totalReceived / totalInvoiced) * 100) : 0;
  const pei = totalExpenses > 0 ? Math.round((totalPaidToVendors / totalExpenses) * 100) : 0;

  const financial: FinancialAnalytics = {
    totalInvoiced, totalReceived, outstanding, overdue: overdueAmount,
    totalExpenses, totalPaidToVendors, netCashflow: totalReceived - totalPaidToVendors,
    collectionRate: cei,
    cei, pei,
    avgReceivableDays, avgPayableDays,
    lateReceiptsCount, latePaymentsCount,
    revenueTrend, expenseTrend, cashflowTrend,
    receivableAging, payableAging,
    clientBreakdown, vendorBreakdown, invoiceDetails,
  };

  // ── Employees ───────────────────────────────────────────────────────────────
  const empMetrics: EmployeeMetrics[] = rawEmployees.map((emp: any) => {
    const rolesArr: string[] = Array.isArray(emp.roles) ? emp.roles : [];
    const empRole = rolesArr[0] || "member";
    const empName = (emp.name || "").toLowerCase();
    // leads.assigned_to may store a role name ("sales"), full name, or ID
    const assigned = leads.filter((l: any) => {
      const at = String(l.assigned_to || "").toLowerCase();
      return at === emp.id || at === empName || rolesArr.some((r: string) => r.toLowerCase() === at);
    });
    const won = assigned.filter((l: any) => l.stage === "won");
    // active projects where assigned_to matches this employee
    const empActiveProjects = projects.filter((p: any) => {
      if (p.status !== "in_progress") return false;
      const at = String(p.assigned_to || "").toLowerCase();
      return at === emp.id || at === empName || rolesArr.some((r: string) => r.toLowerCase() === at);
    });
    const empDelayedProjects = empActiveProjects.filter((p: any) => p.health_status === "delayed").length;
    const avgEmpProgress = empActiveProjects.length > 0
      ? Math.round(empActiveProjects.reduce((s: number, p: any) => s + (Number(p.project_progress) || 0), 0) / empActiveProjects.length)
      : 0;
    return {
      id: emp.id,
      name: emp.name || "Unknown",
      role: empRole,
      assignedLeads: assigned.length,
      convertedLeads: won.length,
      conversionRate: assigned.length > 0 ? Math.round((won.length / assigned.length) * 100) : 0,
      avgResponseTimeHours: 0,
      tasksCompleted: 0,
      overdueTasks: empDelayedProjects,
      activeProjects: empActiveProjects.length,
      executionCompletionPercent: avgEmpProgress,
    };
  });

  return { sales, projects: projectsAnalytics, financial, employees: empMetrics };
}

// -- Hook --

export function useAnalytics(tenantId: string | null, dateRange: DateRange): AnalyticsData {
  const queryClient = useQueryClient();
  const startMs = dateRange.start.getTime();
  const endMs = dateRange.end.getTime();
  const qk = ["analytics", startMs, endMs] as const;

  const { data: raw, isLoading: loading, error: queryError } = useQuery<RawData>({
    queryKey: qk,
    queryFn: async () => {
      const params = new URLSearchParams({
        start: dateRange.start.toISOString(),
        end: dateRange.end.toISOString(),
      });
      const res = await fetch(`/api/analytics?${params}`);
      if (!res.ok) throw new Error("Failed to load analytics data");
      return res.json();
    },
    staleTime: 0,
  });

  const computed = useMemo<AnalyticsRawData | null>(
    () => (raw ? compute(raw, dateRange) : null),
    [raw, dateRange]
  );

  const refetch = useCallback(
    () => queryClient.invalidateQueries({ queryKey: qk }),
    [queryClient, qk]
  );

  return {
    sales:     computed?.sales     ?? emptySales,
    projects:  computed?.projects  ?? emptyProjects,
    financial: computed?.financial ?? emptyFinancial,
    employees: computed?.employees ?? [],
    loading,
    error: queryError ? (queryError as Error).message : null,
    refetch,
  };
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTenantAuth } from "@/hooks/useTenantAuth";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useAnalytics } from "@/hooks/useAnalytics";
import {
  TimePreset,
  DateRange,
  getDateRangeForPreset,
  formatCurrency,
} from "@/lib/utils/analyticsHelpers";
import TimeFilter from "@/components/analytics/TimeFilter";
import SalesFunnel from "@/components/analytics/charts/SalesFunnel";
import DistributionPie from "@/components/analytics/charts/DistributionPie";
import TrendLine from "@/components/analytics/charts/TrendLine";
import DistributionBar from "@/components/analytics/charts/DistributionBar";
import AgingChart from "@/components/analytics/charts/AgingChart";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  TrendingUp,
  TrendingDown,
  Users,
  Briefcase,
  IndianRupee,
  Target,
  Clock,
  AlertCircle,
  CheckCircle,
  XCircle,
  ShieldAlert,
  Info,
} from "lucide-react";
import type { EmployeeMetrics } from "@/hooks/useAnalytics";

export default function AnalyticsPage() {
  const { tenant, isAuthenticated, loading: authLoading } = useTenantAuth();
  const currentUser = useCurrentUser();
  const router = useRouter();

  const [preset, setPreset] = useState<TimePreset>("this_month");
  const [dateRange, setDateRange] = useState<DateRange>(
    getDateRangeForPreset("this_month")
  );

  const { sales, projects, financial, employees, loading, error } =
    useAnalytics(tenant?.id || null, dateRange);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.push("/login");
    }
  }, [authLoading, isAuthenticated, router]);

  const handleTimeChange = (newPreset: TimePreset, newRange: DateRange) => {
    setPreset(newPreset);
    setDateRange(newRange);
  };

  if (!currentUser.loading && !currentUser.can("view_analytics")) {
    return (
      <div className="p-12 text-center">
        <ShieldAlert className="h-12 w-12 text-gray-300 mx-auto mb-4" />
        <h2 className="text-lg font-semibold text-gray-900">Access Denied</h2>
        <p className="text-sm text-gray-500 mt-1">You don&apos;t have permission to view analytics.</p>
        <p className="text-xs text-gray-400 mt-2">Contact your admin to request access.</p>
      </div>
    );
  }

  if (authLoading || loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-indigo mx-auto mb-4"></div>
          <div className="text-sm text-muted-foreground">Loading analytics...</div>
        </div>
      </div>
    );
  }

  if (!tenant) return null;

  if (error) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="text-center">
          <AlertCircle className="h-8 w-8 text-red-400 mx-auto mb-4" />
          <div className="text-sm text-red-500">{error}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Analytics</h1>
          <p className="text-muted-foreground">
            Track performance across sales, projects, finances, and team.
          </p>
        </div>
        <TimeFilter
          value={preset}
          dateRange={dateRange}
          onChange={handleTimeChange}
        />
      </div>

      {/* Tabs */}
      <Tabs defaultValue="sales">
        <TabsList className="grid w-full grid-cols-4 max-w-md">
          <TabsTrigger value="sales">Sales</TabsTrigger>
          <TabsTrigger value="projects">Projects</TabsTrigger>
          <TabsTrigger value="financial">Financial</TabsTrigger>
          <TabsTrigger value="team">Team</TabsTrigger>
        </TabsList>

        {/* ─── Sales Tab ─── */}
        <TabsContent value="sales" className="space-y-6 mt-6">
          {/* Empty state notice — only after data has loaded */}
          {!loading && sales.totalLeads === 0 && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-500/20 bg-amber-500/[0.04] px-5 py-4">
              <Info className="h-4 w-4 text-amber-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-amber-400">No leads in the pipeline yet</p>
                <p className="text-xs text-amber-400/70 mt-0.5">Add leads from <Link href="/dashboard/orders" className="underline underline-offset-2">Sales Pipeline</Link> to start seeing analytics here.</p>
              </div>
            </div>
          )}

          {/* KPI Cards */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <KPICard
              label="Total Leads"
              value={sales.totalLeads}
              icon={<Target className="h-5 w-5 text-gray-300" />}
            />
            <KPICard
              label="Converted Leads"
              value={sales.convertedLeads}
              icon={<CheckCircle className="h-5 w-5 text-green-300" />}
            />
            <KPICard
              label="Conversion Rate"
              value={`${sales.conversionRate}%`}
              icon={<TrendingUp className="h-5 w-5 text-blue-300" />}
            />
            <KPICard
              label="Pipeline Value"
              value={formatCurrency(sales.totalPipelineValue)}
              icon={<IndianRupee className="h-5 w-5 text-gray-300" />}
            />
          </div>

          {/* Secondary KPIs */}
          <div className="grid gap-4 md:grid-cols-3">
            <KPICard
              label="Avg Lead Score"
              value={sales.avgLeadScore}
              icon={<Target className="h-5 w-5 text-gray-300" />}
            />
            <KPICard
              label="Avg Conversion Time"
              value={`${sales.avgConversionTimeDays} days`}
              icon={<Clock className="h-5 w-5 text-gray-300" />}
            />
            <KPICard
              label="Lost Leads"
              value={sales.lostLeads}
              icon={<XCircle className="h-5 w-5 text-red-300" />}
            />
          </div>

          {/* Charts */}
          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard title="Sales Funnel">
              <SalesFunnel data={sales.funnelData} />
            </ChartCard>
            <ChartCard title="Lead Temperature Distribution">
              <DistributionPie
                data={[
                  { name: "Hot 🔥", value: sales.temperatureDistribution.hot, color: "#EF4444" },
                  { name: "Warm", value: sales.temperatureDistribution.warm, color: "#F59E0B" },
                  { name: "Cold", value: sales.temperatureDistribution.cold, color: "#3B82F6" },
                ]}
              />
            </ChartCard>
          </div>

          <ChartCard title="Leads Over Time">
            <TrendLine
              data={sales.leadsOverTime}
              xKey="date"
              lines={[{ key: "count", color: "#3B82F6", name: "Leads" }]}
            />
          </ChartCard>

          <ChartCard title="Lead Source Breakdown">
            <DistributionBar
              data={sales.sourceBreakdown.map((s, i) => ({
                label: formatSourceLabel(s.source),
                value: s.count,
                color: SOURCE_COLORS[i % SOURCE_COLORS.length],
              }))}
            />
          </ChartCard>
        </TabsContent>

        {/* ─── Projects Tab ─── */}
        <TabsContent value="projects" className="space-y-6 mt-6">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
            <KPICard
              label="Active Projects"
              value={projects.activeProjects}
              icon={<Briefcase className="h-5 w-5 text-blue-300" />}
            />
            <KPICard
              label="Completed"
              value={projects.completedProjects}
              icon={<CheckCircle className="h-5 w-5 text-green-300" />}
            />
            <KPICard
              label="Delayed"
              value={projects.delayedProjects}
              icon={<AlertCircle className="h-5 w-5 text-red-300" />}
              danger={projects.delayedProjects > 0}
            />
            <KPICard
              label="On-track"
              value={`${projects.onTrackPercent}%`}
              icon={<TrendingUp className="h-5 w-5 text-green-300" />}
            />
            <KPICard
              label="Avg Progress"
              value={`${projects.avgProjectProgress}%`}
              icon={<Target className="h-5 w-5 text-blue-300" />}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <KPICard
              label="Avg Completion Time"
              value={`${projects.avgCompletionTimeDays} days`}
              icon={<Clock className="h-5 w-5 text-gray-300" />}
            />
            <KPICard
              label="Total Project Value"
              value={formatCurrency(projects.totalProjectValue)}
              icon={<IndianRupee className="h-5 w-5 text-gray-300" />}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard title="Stage Distribution">
              <DistributionBar
                data={projects.stageDistribution.map((s) => ({
                  label: formatStatusLabel(s.status),
                  value: s.count,
                  color: STATUS_COLORS[s.status] || "#94A3B8",
                }))}
              />
            </ChartCard>
            <ChartCard title="Health Distribution">
              <DistributionPie
                data={projects.healthDistribution.map((h) => ({
                  name: formatHealthLabel(h.health),
                  value: h.count,
                  color: HEALTH_COLORS[h.health] || "#94A3B8",
                }))}
              />
            </ChartCard>
          </div>
        </TabsContent>

        {/* ─── Financial Tab ─── */}
        <TabsContent value="financial" className="space-y-6 mt-6">
          {/* Top KPI Row */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <KPICard
              label="Client Outstanding"
              value={formatCurrency(financial.outstanding)}
              icon={<IndianRupee className="h-5 w-5 text-blue-300" />}
            />
            <KPICard
              label="Overdue from Clients"
              value={formatCurrency(financial.overdue)}
              icon={<AlertCircle className="h-5 w-5 text-red-300" />}
              danger={financial.overdue > 0}
            />
            <KPICard
              label="CEI — Collection Rate"
              value={`${financial.cei}%`}
              icon={<Target className="h-5 w-5 text-green-300" />}
            />
            <KPICard
              label="Net Cash Position"
              value={formatCurrency(financial.netCashflow)}
              icon={
                financial.netCashflow >= 0
                  ? <TrendingUp className="h-5 w-5 text-green-300" />
                  : <TrendingDown className="h-5 w-5 text-red-300" />
              }
              positive={financial.netCashflow >= 0}
            />
          </div>

          {/* Secondary KPIs */}
          <div className="grid gap-4 md:grid-cols-3">
            <KPICard
              label="Total Invoiced"
              value={formatCurrency(financial.totalInvoiced)}
              icon={<IndianRupee className="h-5 w-5 text-gray-300" />}
            />
            <KPICard
              label="Total Received"
              value={formatCurrency(financial.totalReceived)}
              icon={<TrendingUp className="h-5 w-5 text-green-300" />}
            />
            <KPICard
              label="Vendor Outstanding"
              value={formatCurrency(Math.max(0, financial.totalExpenses - financial.totalPaidToVendors))}
              icon={<TrendingDown className="h-5 w-5 text-amber-300" />}
            />
          </div>

          {/* AR-AP Sub-Tabs */}
          <Tabs defaultValue="overview">
            <TabsList className="grid w-full grid-cols-3 max-w-sm">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="ar">Receivables</TabsTrigger>
              <TabsTrigger value="ap">Payables</TabsTrigger>
            </TabsList>

            {/* ── Overview ── */}
            <TabsContent value="overview" className="space-y-6 mt-4">
              {/* Client Invoice Quick View + Vendor Quick View */}
              <div className="grid gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader className="border-b border-[var(--border)] py-4 px-6">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-blue-400 inline-block" />
                      <CardTitle className="text-sm font-bold text-foreground">Client Invoice Quick View</CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent className="p-0">
                    {financial.clientBreakdown.length === 0 ? (
                      <div className="py-10 text-center text-sm text-muted-foreground">No client invoice data</div>
                    ) : (
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow className="hover:bg-transparent">
                              <TableHead className="pl-6 text-[10px] uppercase tracking-wider">Client</TableHead>
                              <TableHead className="text-[10px] uppercase tracking-wider">Invoiced</TableHead>
                              <TableHead className="text-[10px] uppercase tracking-wider">Received</TableHead>
                              <TableHead className="text-[10px] uppercase tracking-wider">Outstanding</TableHead>
                              <TableHead className="pr-6 text-[10px] uppercase tracking-wider text-red-400">Overdue</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {financial.clientBreakdown.map((c) => (
                              <TableRow key={c.client}>
                                <TableCell className="pl-6 font-medium text-sm">{c.client}</TableCell>
                                <TableCell className="text-sm text-muted-foreground">{formatCurrency(c.totalInvoiced)}</TableCell>
                                <TableCell className="text-sm text-green-400">{formatCurrency(c.totalReceived)}</TableCell>
                                <TableCell className="text-sm text-blue-400 font-semibold">{formatCurrency(c.outstanding)}</TableCell>
                                <TableCell className="pr-6 text-sm">
                                  {c.overdue > 0
                                    ? <span className="text-red-400 font-semibold">{formatCurrency(c.overdue)}</span>
                                    : <span className="text-green-400">—</span>}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="border-b border-[var(--border)] py-4 px-6">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-amber-400 inline-block" />
                      <CardTitle className="text-sm font-bold text-foreground">Vendor Bills Coming Up</CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent className="p-0">
                    {financial.vendorBreakdown.length === 0 ? (
                      <div className="py-10 text-center text-sm text-muted-foreground">No vendor bill data</div>
                    ) : (
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow className="hover:bg-transparent">
                              <TableHead className="pl-6 text-[10px] uppercase tracking-wider">Vendor</TableHead>
                              <TableHead className="text-[10px] uppercase tracking-wider">Billed</TableHead>
                              <TableHead className="text-[10px] uppercase tracking-wider">Paid</TableHead>
                              <TableHead className="text-[10px] uppercase tracking-wider">Outstanding</TableHead>
                              <TableHead className="pr-6 text-[10px] uppercase tracking-wider text-red-400">Overdue</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {financial.vendorBreakdown.map((v) => (
                              <TableRow key={v.vendor}>
                                <TableCell className="pl-6 font-medium text-sm">{v.vendor}</TableCell>
                                <TableCell className="text-sm text-muted-foreground">{formatCurrency(v.totalBilled)}</TableCell>
                                <TableCell className="text-sm text-green-400">{formatCurrency(v.totalPaid)}</TableCell>
                                <TableCell className="text-sm text-amber-400 font-semibold">{formatCurrency(v.outstanding)}</TableCell>
                                <TableCell className="pr-6 text-sm">
                                  {v.overdue > 0
                                    ? <span className="text-red-400 font-semibold">{formatCurrency(v.overdue)}</span>
                                    : <span className="text-green-400">—</span>}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Calendarized Cashflow Chart */}
              <ChartCard title="Client Outstanding vs Vendor Past Due — Monthly">
                <TrendLine
                  data={financial.cashflowTrend}
                  xKey="month"
                  lines={[
                    { key: "outstanding", color: "#3B82F6", name: "Client Outstanding" },
                    { key: "vendorDue", color: "#F59E0B", name: "Vendor Past Due" },
                  ]}
                  formatYAxis={(v) => formatCurrency(v)}
                />
              </ChartCard>

              {/* Revenue & Expense Trends */}
              <div className="grid gap-6 lg:grid-cols-2">
                <ChartCard title="Revenue Trend">
                  <TrendLine
                    data={financial.revenueTrend}
                    xKey="month"
                    lines={[
                      { key: "invoiced", color: "#3B82F6", name: "Invoiced" },
                      { key: "received", color: "#10B981", name: "Received" },
                    ]}
                    formatYAxis={(v) => formatCurrency(v)}
                  />
                </ChartCard>
                <ChartCard title="Expense Trend">
                  <TrendLine
                    data={financial.expenseTrend}
                    xKey="month"
                    lines={[
                      { key: "billed", color: "#F59E0B", name: "Billed" },
                      { key: "paid", color: "#EF4444", name: "Paid" },
                    ]}
                    formatYAxis={(v) => formatCurrency(v)}
                  />
                </ChartCard>
              </div>

              {/* Aging Chart */}
              <ChartCard title="Receivable vs Payable Aging Buckets">
                <AgingChart receivable={financial.receivableAging} payable={financial.payableAging} />
              </ChartCard>

              {/* Metrics Tables */}
              <div className="grid gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader className="border-b border-[var(--border)] py-4 px-6">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-blue-400 inline-block" />
                      <CardTitle className="text-sm font-bold text-foreground">Client Receivable Metrics</CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent className="p-0">
                    <table className="w-full text-sm">
                      <tbody>
                        {([
                          ["Total Outstanding", formatCurrency(financial.outstanding)],
                          ["Total Invoiced", formatCurrency(financial.totalInvoiced)],
                          ["Total Received", formatCurrency(financial.totalReceived)],
                          ["Overdue Amount", formatCurrency(financial.overdue)],
                          ["CEI (Collection Rate)", `${financial.cei}%`],
                          ["Avg Receivable Days", `${financial.avgReceivableDays} days`],
                          ["Late Receipts", `${financial.lateReceiptsCount} invoice${financial.lateReceiptsCount !== 1 ? "s" : ""}`],
                          ["Active Clients", `${financial.clientBreakdown.length}`],
                        ] as [string, string][]).map(([label, value], i) => (
                          <tr key={label} className={i % 2 === 0 ? "bg-muted/20" : ""}>
                            <td className="px-6 py-2.5 text-muted-foreground">{label}</td>
                            <td className="px-6 py-2.5 text-right font-semibold text-foreground">{value}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="border-b border-[var(--border)] py-4 px-6">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-amber-400 inline-block" />
                      <CardTitle className="text-sm font-bold text-foreground">Vendor Payable Metrics</CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent className="p-0">
                    <table className="w-full text-sm">
                      <tbody>
                        {([
                          ["Total Outstanding", formatCurrency(Math.max(0, financial.totalExpenses - financial.totalPaidToVendors))],
                          ["Total Billed", formatCurrency(financial.totalExpenses)],
                          ["Total Paid", formatCurrency(financial.totalPaidToVendors)],
                          ["Overdue Amount", formatCurrency(financial.payableAging.thirtyOne + financial.payableAging.sixtyOne + financial.payableAging.ninetyPlus)],
                          ["PEI (Payment Rate)", `${financial.pei}%`],
                          ["Avg Payable Days", `${financial.avgPayableDays} days`],
                          ["Late Payments", `${financial.latePaymentsCount} bill${financial.latePaymentsCount !== 1 ? "s" : ""}`],
                          ["Active Vendors", `${financial.vendorBreakdown.length}`],
                        ] as [string, string][]).map(([label, value], i) => (
                          <tr key={label} className={i % 2 === 0 ? "bg-muted/20" : ""}>
                            <td className="px-6 py-2.5 text-muted-foreground">{label}</td>
                            <td className="px-6 py-2.5 text-right font-semibold text-foreground">{value}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            {/* ── Accounts Receivable Detail ── */}
            <TabsContent value="ar" className="space-y-4 mt-4">
              <Card className="overflow-hidden">
                <CardHeader className="border-b border-[var(--border)] py-4 px-6">
                  <CardTitle className="text-sm font-bold text-foreground">Accounts Receivable — Invoice Detail</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  {financial.invoiceDetails.length === 0 ? (
                    <div className="py-12 text-center text-sm text-muted-foreground">No invoice data available for this period</div>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow className="hover:bg-transparent">
                            <TableHead className="pl-6 text-[10px] uppercase tracking-wider">Invoice #</TableHead>
                            <TableHead className="text-[10px] uppercase tracking-wider">Client</TableHead>
                            <TableHead className="text-[10px] uppercase tracking-wider">Amount</TableHead>
                            <TableHead className="text-[10px] uppercase tracking-wider">Paid</TableHead>
                            <TableHead className="text-[10px] uppercase tracking-wider">Balance</TableHead>
                            <TableHead className="text-[10px] uppercase tracking-wider">Due Date</TableHead>
                            <TableHead className="text-[10px] uppercase tracking-wider">Status</TableHead>
                            <TableHead className="text-[10px] uppercase tracking-wider text-red-400">Late?</TableHead>
                            <TableHead className="text-[10px] uppercase tracking-wider">Days O/D</TableHead>
                            <TableHead className="pr-6 text-[10px] uppercase tracking-wider">Ageing</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {financial.invoiceDetails.map((inv) => (
                            <TableRow key={inv.id}>
                              <TableCell className="pl-6 font-mono text-xs text-muted-foreground">{inv.invoiceNumber}</TableCell>
                              <TableCell className="font-medium text-sm">{inv.client}</TableCell>
                              <TableCell className="text-sm">{formatCurrency(inv.amount)}</TableCell>
                              <TableCell className="text-sm text-green-400">{formatCurrency(inv.paidAmount)}</TableCell>
                              <TableCell className={`text-sm font-semibold ${inv.amount - inv.paidAmount > 0 ? "text-blue-400" : "text-green-400"}`}>
                                {formatCurrency(Math.max(0, inv.amount - inv.paidAmount))}
                              </TableCell>
                              <TableCell className="text-sm text-muted-foreground">
                                {inv.dueDate ? new Date(inv.dueDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—"}
                              </TableCell>
                              <TableCell>
                                <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                                  inv.status === "paid" ? "bg-green-500/10 text-green-400"
                                  : inv.status === "partial" ? "bg-blue-500/10 text-blue-400"
                                  : "bg-amber-500/10 text-amber-400"
                                }`}>
                                  {inv.status.charAt(0).toUpperCase() + inv.status.slice(1)}
                                </span>
                              </TableCell>
                              <TableCell>
                                {inv.isLate
                                  ? <span className="text-xs font-bold text-red-400">YES</span>
                                  : <span className="text-xs text-green-400">No</span>}
                              </TableCell>
                              <TableCell className={`text-sm ${inv.receivableDays > 0 ? "text-red-400 font-bold" : "text-muted-foreground"}`}>
                                {inv.receivableDays > 0 ? `${inv.receivableDays}d` : "—"}
                              </TableCell>
                              <TableCell className="pr-6">
                                <span className={`text-xs px-2 py-0.5 rounded-full ${
                                  inv.ageing === "Current" ? "bg-green-500/10 text-green-400"
                                  : inv.ageing === "1-30 days" ? "bg-yellow-500/10 text-yellow-400"
                                  : inv.ageing === "31-60 days" ? "bg-orange-500/10 text-orange-400"
                                  : "bg-red-500/10 text-red-400"
                                }`}>
                                  {inv.ageing}
                                </span>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* ── Accounts Payable Detail ── */}
            <TabsContent value="ap" className="space-y-4 mt-4">
              <Card className="overflow-hidden">
                <CardHeader className="border-b border-[var(--border)] py-4 px-6">
                  <CardTitle className="text-sm font-bold text-foreground">Accounts Payable — Vendor Summary</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  {financial.vendorBreakdown.length === 0 ? (
                    <div className="py-12 text-center text-sm text-muted-foreground">No vendor bill data available for this period</div>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow className="hover:bg-transparent">
                            <TableHead className="pl-6 text-[10px] uppercase tracking-wider">Vendor</TableHead>
                            <TableHead className="text-[10px] uppercase tracking-wider">Total Billed</TableHead>
                            <TableHead className="text-[10px] uppercase tracking-wider">Total Paid</TableHead>
                            <TableHead className="text-[10px] uppercase tracking-wider">Outstanding</TableHead>
                            <TableHead className="text-[10px] uppercase tracking-wider text-red-400">Overdue</TableHead>
                            <TableHead className="text-[10px] uppercase tracking-wider">Pay Rate</TableHead>
                            <TableHead className="pr-6 text-[10px] uppercase tracking-wider"># Bills</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {financial.vendorBreakdown.map((v) => {
                            const payRate = v.totalBilled > 0 ? Math.round((v.totalPaid / v.totalBilled) * 100) : 0;
                            return (
                              <TableRow key={v.vendor}>
                                <TableCell className="pl-6 font-medium text-sm">{v.vendor}</TableCell>
                                <TableCell className="text-sm text-muted-foreground">{formatCurrency(v.totalBilled)}</TableCell>
                                <TableCell className="text-sm text-green-400">{formatCurrency(v.totalPaid)}</TableCell>
                                <TableCell className="text-sm text-amber-400 font-semibold">{formatCurrency(v.outstanding)}</TableCell>
                                <TableCell className="text-sm">
                                  {v.overdue > 0
                                    ? <span className="text-red-400 font-semibold">{formatCurrency(v.overdue)}</span>
                                    : <span className="text-green-400">—</span>}
                                </TableCell>
                                <TableCell>
                                  <div className="flex items-center gap-2">
                                    <div className="w-16 h-1.5 rounded-full bg-muted overflow-hidden">
                                      <div className="h-full bg-amber-400 rounded-full" style={{ width: `${payRate}%` }} />
                                    </div>
                                    <span className="text-xs text-muted-foreground">{payRate}%</span>
                                  </div>
                                </TableCell>
                                <TableCell className="pr-6 text-sm text-muted-foreground">{v.billCount}</TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </TabsContent>

        {/* ─── Team Tab ─── */}
        <TabsContent value="team" className="space-y-6 mt-6">
          {employees.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="h-16 w-16 rounded-2xl bg-muted/40 flex items-center justify-center mb-4">
                <Users className="h-7 w-7 text-muted-foreground/40" />
              </div>
              <p className="text-sm font-semibold text-muted-foreground">No team members found</p>
              <p className="text-xs text-muted-foreground/50 mt-1 max-w-xs">
                Add employees from the <Link href="/dashboard/employees" className="underline underline-offset-2">Employees</Link> section to track team performance here.
              </p>
            </div>
          ) : (
            <>
              {/* Summary bar */}
              <div className="grid gap-4 md:grid-cols-3">
                <KPICard
                  label="Team Size"
                  value={employees.length}
                  icon={<Users className="h-5 w-5 text-blue-300" />}
                />
                <KPICard
                  label="Total Converted Leads"
                  value={employees.reduce((s, e) => s + e.convertedLeads, 0)}
                  icon={<CheckCircle className="h-5 w-5 text-green-300" />}
                />
                <KPICard
                  label="Team Avg Conversion"
                  value={`${employees.length > 0 ? Math.round(employees.reduce((s, e) => s + e.conversionRate, 0) / employees.length) : 0}%`}
                  icon={<TrendingUp className="h-5 w-5 text-blue-300" />}
                />
              </div>

              {/* Employee Cards Grid — role-specific KPIs */}
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {employees.map((emp) => (
                  <EmployeeCard key={emp.id} emp={emp} financial={financial} />
                ))}
              </div>

              {/* Charts */}
              <div className="grid gap-6 lg:grid-cols-2">
                <ChartCard title="Top Performers — Converted Leads">
                  <DistributionBar
                    data={[...employees]
                      .sort((a, b) => b.convertedLeads - a.convertedLeads)
                      .slice(0, 8)
                      .map((emp) => ({
                        label: emp.name.split(" ")[0],
                        value: emp.convertedLeads,
                        color: "#10B981",
                      }))}
                  />
                </ChartCard>
                <ChartCard title="Lead Assignment Distribution">
                  <DistributionBar
                    data={[...employees]
                      .sort((a, b) => b.assignedLeads - a.assignedLeads)
                      .slice(0, 8)
                      .map((emp) => ({
                        label: emp.name.split(" ")[0],
                        value: emp.assignedLeads,
                        color: "#3B82F6",
                      }))}
                  />
                </ChartCard>
              </div>
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ── Helper Components ───────────────────────────────────────

function KPICard({
  label,
  value,
  icon,
  danger,
  positive,
}: {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  danger?: boolean;
  positive?: boolean;
}) {
  return (
    <Card className={danger ? "border-red-500/20 bg-red-500/[0.03]" : ""}>
      <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
        <CardTitle
          className={`text-[10px] font-bold uppercase tracking-wider ${
            danger ? "text-red-400" : "text-muted-foreground"
          }`}
        >
          {label}
        </CardTitle>
        {icon}
      </CardHeader>
      <CardContent>
        <div
          className={`text-3xl font-bold ${
            danger
              ? "text-red-400"
              : positive === false
              ? "text-red-400"
              : positive
              ? "text-green-400"
              : "text-foreground"
          }`}
        >
          {value}
        </div>
      </CardContent>
    </Card>
  );
}

function ChartCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="border-b border-[var(--border)] py-4 px-6">
        <CardTitle className="text-sm font-bold text-foreground">
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-6">{children}</CardContent>
    </Card>
  );
}

// ── Label Formatters ────────────────────────────────────────

const SOURCE_COLORS = [
  "#3B82F6",
  "#10B981",
  "#F59E0B",
  "#EF4444",
  "#8B5CF6",
  "#EC4899",
  "#06B6D4",
  "#84CC16",
];

const STATUS_COLORS: Record<string, string> = {
  planning: "#3B82F6",
  in_progress: "#F59E0B",
  completed: "#10B981",
  on_hold: "#94A3B8",
  cancelled: "#EF4444",
};

const HEALTH_COLORS: Record<string, string> = {
  on_track: "#10B981",
  at_risk: "#F59E0B",
  delayed: "#EF4444",
  unknown: "#94A3B8",
};

function formatSourceLabel(source: string): string {
  return source
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatStatusLabel(status: string): string {
  return status
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatHealthLabel(health: string): string {
  return health
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

const ROLE_BADGE: Record<string, string> = {
  owner:           "bg-purple-500/10 text-purple-400",
  admin:           "bg-purple-500/10 text-purple-400",
  project_manager: "bg-blue-500/10 text-blue-400",
  designer:        "bg-pink-500/10 text-pink-400",
  supervisor:      "bg-orange-500/10 text-orange-400",
  sales:           "bg-green-500/10 text-green-400",
  accountant:      "bg-amber-500/10 text-amber-400",
};

const AVATAR_COLORS = [
  "bg-blue-500/20 text-blue-400",
  "bg-purple-500/20 text-purple-400",
  "bg-green-500/20 text-green-400",
  "bg-orange-500/20 text-orange-400",
  "bg-pink-500/20 text-pink-400",
  "bg-amber-500/20 text-amber-400",
  "bg-teal-500/20 text-teal-400",
];

function EmployeeCard({ emp, financial }: { emp: EmployeeMetrics; financial: import("@/hooks/useAnalytics").FinancialAnalytics }) {
  const initials = emp.name.split(" ").map((n) => n[0] ?? "").join("").slice(0, 2).toUpperCase();
  const colorIdx = emp.name.charCodeAt(0) % AVATAR_COLORS.length;
  const avatarColor = AVATAR_COLORS[colorIdx];
  const roleClass = ROLE_BADGE[emp.role] || "bg-gray-500/10 text-gray-400";
  const roleLabel = emp.role.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  const isSales    = ["sales"].includes(emp.role);
  const isAdmin    = ["owner", "admin"].includes(emp.role);
  const isDesigner = emp.role === "designer";
  const isSupervisor = ["supervisor", "site_supervisor", "project_manager"].includes(emp.role);
  const isAccountant = emp.role === "accountant";

  return (
    <Card>
      <CardContent className="p-5">
        {/* Header */}
        <div className="flex items-center gap-3 mb-4">
          <div className={`h-10 w-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${avatarColor}`}>
            {initials}
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-sm text-foreground truncate">{emp.name}</p>
            <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold uppercase tracking-wider ${roleClass}`}>
              {roleLabel}
            </span>
          </div>
        </div>

        <div className="space-y-3 text-xs">
          {/* ── Sales ── */}
          {(isSales || isAdmin) && (<>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Assigned Leads</span>
              <span className="font-semibold text-foreground">{emp.assignedLeads}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Converted</span>
              <span className={`font-semibold ${emp.convertedLeads > 0 ? "text-green-400" : "text-muted-foreground"}`}>{emp.convertedLeads}</span>
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-muted-foreground">Conv. Rate</span>
                <span className={`font-bold ${emp.conversionRate >= 30 ? "text-green-400" : emp.conversionRate > 0 ? "text-blue-400" : "text-muted-foreground"}`}>{emp.conversionRate}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                <div className={`h-full rounded-full ${emp.conversionRate >= 30 ? "bg-green-400" : "bg-blue-400"}`} style={{ width: `${Math.min(emp.conversionRate, 100)}%` }} />
              </div>
            </div>
            {isAdmin && (
              <div className="flex justify-between pt-1 border-t border-[var(--border)]">
                <span className="text-muted-foreground">Active Projects</span>
                <span className="font-semibold text-foreground">{emp.activeProjects}</span>
              </div>
            )}
          </>)}

          {/* ── Designer ── */}
          {isDesigner && (<>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Active Projects</span>
              <span className={`font-semibold ${emp.activeProjects > 0 ? "text-blue-400" : "text-muted-foreground"}`}>{emp.activeProjects}</span>
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-muted-foreground">Avg Progress</span>
                <span className="font-bold text-blue-400">{emp.executionCompletionPercent}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                <div className="h-full rounded-full bg-blue-400" style={{ width: `${emp.executionCompletionPercent}%` }} />
              </div>
            </div>
            <div className="flex justify-between pt-1 border-t border-[var(--border)]">
              <span className="text-muted-foreground">Delayed</span>
              <span className={`font-semibold ${emp.overdueTasks > 0 ? "text-red-400" : "text-green-400"}`}>{emp.overdueTasks}</span>
            </div>
          </>)}

          {/* ── Supervisor / PM ── */}
          {isSupervisor && (<>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Active Projects</span>
              <span className={`font-semibold ${emp.activeProjects > 0 ? "text-blue-400" : "text-muted-foreground"}`}>{emp.activeProjects}</span>
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-muted-foreground">Avg Progress</span>
                <span className="font-bold text-blue-400">{emp.executionCompletionPercent}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                <div className="h-full rounded-full bg-blue-400" style={{ width: `${emp.executionCompletionPercent}%` }} />
              </div>
            </div>
            <div className="flex justify-between pt-1 border-t border-[var(--border)]">
              <span className="text-muted-foreground">Delayed Projects</span>
              <span className={`font-semibold ${emp.overdueTasks > 0 ? "text-red-400 font-bold" : "text-green-400"}`}>{emp.overdueTasks}</span>
            </div>
          </>)}

          {/* ── Accountant ── */}
          {isAccountant && (<>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total Invoiced</span>
              <span className="font-semibold text-foreground">{formatCurrency(financial.totalInvoiced)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total Received</span>
              <span className="font-semibold text-green-400">{formatCurrency(financial.totalReceived)}</span>
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-muted-foreground">Collection Rate</span>
                <span className={`font-bold ${financial.cei >= 70 ? "text-green-400" : "text-amber-400"}`}>{financial.cei}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                <div className={`h-full rounded-full ${financial.cei >= 70 ? "bg-green-400" : "bg-amber-400"}`} style={{ width: `${financial.cei}%` }} />
              </div>
            </div>
            <div className="flex justify-between pt-1 border-t border-[var(--border)]">
              <span className="text-muted-foreground">Outstanding</span>
              <span className={`font-semibold ${financial.outstanding > 0 ? "text-blue-400" : "text-muted-foreground"}`}>{formatCurrency(financial.outstanding)}</span>
            </div>
          </>)}

          {/* ── Default (member / unknown) ── */}
          {!isSales && !isAdmin && !isDesigner && !isSupervisor && !isAccountant && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">Active Projects</span>
              <span className="font-semibold text-foreground">{emp.activeProjects}</span>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

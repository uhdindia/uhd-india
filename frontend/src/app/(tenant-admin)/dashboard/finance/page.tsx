"use client";

import { useState, useMemo } from "react";
import {
  Plus, DollarSign, AlertTriangle, TrendingUp, TrendingDown, FileText, Receipt,
  Mail, Bell, ShieldAlert, Download, Trash2, Settings2,
  ChevronDown, ChevronUp, Wallet,
} from "lucide-react";
import { useTenantAuth } from "@/hooks/useTenantAuth";
import { useFinance } from "@/hooks/useFinance";
import { useProjects } from "@/hooks/useProjects";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useInvoiceSettings } from "@/hooks/useInvoiceSettings";
import type { InvoiceCompanySettings } from "@/hooks/useInvoiceSettings";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Payment, LineItem, BankDetails } from "@/lib/types/finance";
import { generateInvoicePDF } from "@/lib/services/invoicePdfService";

// ── Types ─────────────────────────────────────────────────────────────────────

interface LineItemForm {
  description: string;
  qty: number;
  unit: string;
  rate: number;
}

const defaultLineItem = (): LineItemForm => ({ description: "", qty: 1, unit: "nos", rate: 0 });

const defaultInvoiceForm = () => ({
  invoiceType: "project" as "project" | "standalone",
  projectId: "",
  clientName: "",
  clientAddress: "",
  clientGstin: "",
  invoiceDate: new Date().toISOString().split("T")[0],
  dueDate: "",
  lineItems: [defaultLineItem()],
  taxType: "cgst_sgst" as "cgst_sgst" | "igst",
  taxPercent: 18,
  discount: 0,
  notes: "",
  showBankDetails: false,
  bankName: "",
  accountNo: "",
  ifsc: "",
  branch: "",
  upi: "",
});

const defaultBillForm = () => ({
  projectId: "",
  vendorName: "",
  amount: "",
  dueDate: new Date().toISOString().split("T")[0],
  category: "Materials",
  description: "",
});

// ── Constants ─────────────────────────────────────────────────────────────────

const INVOICE_STATUS_COLORS: Record<string, string> = {
  draft: "bg-gray-100 text-gray-700",
  sent: "bg-blue-100 text-blue-700",
  partial: "bg-amber-100 text-amber-700",
  paid: "bg-green-100 text-green-700",
  overdue: "bg-red-100 text-red-700",
};

const BILL_STATUS_COLORS: Record<string, string> = {
  pending: "bg-yellow-100 text-yellow-700",
  partial: "bg-amber-100 text-amber-700",
  paid: "bg-green-100 text-green-700",
  overdue: "bg-red-100 text-red-700",
};

const PAYMENT_METHODS: Payment["method"][] = ["cash", "bank_transfer", "upi", "cheque", "card", "other"];
const UNIT_OPTIONS = ["nos", "sqft", "sqm", "rft", "lump sum", "hours", "days", "set"];
const BILL_CATEGORIES = ["Materials", "Labor", "Electrical", "Plumbing", "Furniture", "Flooring", "Civil", "Transport", "Other"];

// ── Page ──────────────────────────────────────────────────────────────────────

export default function FinancePage() {
  const { tenant } = useTenantAuth();
  const tenantId = tenant?.id || null;
  const currentUser = useCurrentUser();
  const {
    invoices, vendorBills, stats, loading,
    createInvoice, updateInvoiceStatus, recordInvoicePayment,
    createVendorBill, recordVendorPayment,
    sendPaymentReminder,
  } = useFinance(tenantId);
  const { projects } = useProjects(tenantId);
  const { settings: coSettings, save: saveCoSettings } = useInvoiceSettings();

  // Tab
  const [activeTab, setActiveTab] = useState<"invoices" | "bills">("invoices");

  // Invoice dialog
  const [showCreateInvoice, setShowCreateInvoice] = useState(false);
  const [invoiceForm, setInvoiceForm] = useState(defaultInvoiceForm());
  const [invoiceError, setInvoiceError] = useState("");

  // Bill dialog
  const [showCreateBill, setShowCreateBill] = useState(false);
  const [billForm, setBillForm] = useState(defaultBillForm());
  const [billError, setBillError] = useState("");
  const [savingBill, setSavingBill] = useState(false);

  // Company settings dialog
  const [showSettings, setShowSettings] = useState(false);
  const [settingsForm, setSettingsForm] = useState<InvoiceCompanySettings>(coSettings);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsError, setSettingsError] = useState("");

  // Payment dialog
  const [showPayment, setShowPayment] = useState(false);
  const [paymentTarget, setPaymentTarget] = useState<{ type: "invoice" | "bill"; id: string; outstanding: number } | null>(null);
  const [paymentForm, setPaymentForm] = useState({ amount: "", method: "bank_transfer" as Payment["method"], reference: "" });
  const [paymentError, setPaymentError] = useState("");

  const [sendingReminder, setSendingReminder] = useState<string | null>(null);
  const [sendingBulkReminder, setSendingBulkReminder] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState<string | null>(null);

  const canViewFinance = currentUser.can("view_invoices");
  const canManageInvoices = currentUser.can("manage_invoices");

  // ── Computed totals ───────────────────────────────────────────────────────

  const subtotal = useMemo(() => invoiceForm.lineItems.reduce((s, li) => s + li.qty * li.rate, 0), [invoiceForm.lineItems]);
  const taxAmount = useMemo(() => (subtotal * invoiceForm.taxPercent) / 100, [subtotal, invoiceForm.taxPercent]);
  const grandTotal = useMemo(() => subtotal + taxAmount - (invoiceForm.discount || 0), [subtotal, taxAmount, invoiceForm.discount]);

  // ── Line items ────────────────────────────────────────────────────────────

  const updateLineItem = (index: number, field: keyof LineItemForm, value: any) => {
    const updated = invoiceForm.lineItems.map((li, i) => {
      if (i !== index) return li;
      const next = { ...li, [field]: value };
      if (field === "qty") next.qty = Number(value) || 0;
      if (field === "rate") next.rate = Number(value) || 0;
      return next;
    });
    setInvoiceForm({ ...invoiceForm, lineItems: updated });
  };

  const addLineItem = () => setInvoiceForm({ ...invoiceForm, lineItems: [...invoiceForm.lineItems, defaultLineItem()] });
  const removeLineItem = (i: number) => setInvoiceForm({ ...invoiceForm, lineItems: invoiceForm.lineItems.filter((_, idx) => idx !== i) });

  // ── Formatters ────────────────────────────────────────────────────────────

  const formatAmount = (n: number) => !n ? "₹0" : n >= 100000 ? `₹${(n / 100000).toFixed(1)}L` : `₹${n.toLocaleString("en-IN")}`;
  const formatDate = (ts: any) => {
    if (!ts) return "-";
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" });
  };

  // ── Open invoice dialog ───────────────────────────────────────────────────

  const openCreateInvoice = () => {
    setInvoiceError("");
    setInvoiceForm({
      ...defaultInvoiceForm(),
      notes: coSettings.defaultNotes || "",
      bankName: coSettings.defaultBankName || "",
      accountNo: coSettings.defaultAccountNo || "",
      ifsc: coSettings.defaultIfsc || "",
      branch: coSettings.defaultBranch || "",
      upi: coSettings.defaultUpi || "",
      showBankDetails: !!(coSettings.defaultBankName && coSettings.defaultAccountNo),
    });
    setShowCreateInvoice(true);
  };

  // ── Submit invoice ────────────────────────────────────────────────────────

  const handleCreateInvoice = async () => {
    const isProject = invoiceForm.invoiceType === "project";
    if (isProject && !invoiceForm.projectId) { setInvoiceError("Please select a project."); return; }
    if (!invoiceForm.clientName) { setInvoiceError("Client name is required."); return; }
    if (!invoiceForm.dueDate || invoiceForm.lineItems.length === 0) { setInvoiceError("Due date and at least one line item are required."); return; }
    setInvoiceError("");
    try {
      const project = isProject ? projects.find((p) => p.id === invoiceForm.projectId) : undefined;
      const lineItems: LineItem[] = invoiceForm.lineItems.map((li) => ({ description: li.description, qty: li.qty, unit: li.unit, rate: li.rate, amount: li.qty * li.rate }));
      const bankDetails: BankDetails | undefined =
        invoiceForm.showBankDetails && invoiceForm.bankName && invoiceForm.accountNo && invoiceForm.ifsc
          ? { bankName: invoiceForm.bankName, accountNo: invoiceForm.accountNo, ifsc: invoiceForm.ifsc, branch: invoiceForm.branch, upi: invoiceForm.upi || undefined }
          : undefined;

      await createInvoice({
        projectId: invoiceForm.projectId || "",
        clientId: (project as any)?.customerId || "",
        clientEmail: project?.clientEmail || "",
        clientName: invoiceForm.clientName || project?.clientName || "",
        clientAddress: invoiceForm.clientAddress || undefined,
        clientGstin: invoiceForm.clientGstin || undefined,
        invoiceDate: invoiceForm.invoiceDate,
        amount: grandTotal,
        dueDate: invoiceForm.dueDate,
        lineItems,
        taxType: invoiceForm.taxType,
        taxPercent: invoiceForm.taxPercent,
        taxAmount,
        discountAmount: invoiceForm.discount || 0,
        notes: invoiceForm.notes || undefined,
        bankDetails,
      });
      setInvoiceForm(defaultInvoiceForm());
      setShowCreateInvoice(false);
    } catch (err: any) {
      setInvoiceError(err.message || "Failed to create invoice");
    }
  };

  // ── Submit vendor bill ────────────────────────────────────────────────────

  const handleCreateBill = async () => {
    if (!billForm.projectId || !billForm.vendorName || !billForm.amount || !billForm.dueDate) {
      setBillError("Fill all required fields."); return;
    }
    setSavingBill(true); setBillError("");
    try {
      await createVendorBill({
        projectId: billForm.projectId,
        vendorName: billForm.vendorName,
        amount: parseFloat(billForm.amount),
        dueDate: new Date(billForm.dueDate),
        description: billForm.description || undefined,
      });
      setBillForm(defaultBillForm());
      setShowCreateBill(false);
    } catch (err: any) {
      setBillError(err.message || "Failed to create bill");
    } finally {
      setSavingBill(false);
    }
  };

  // ── Payment ───────────────────────────────────────────────────────────────

  const openPaymentDialog = (type: "invoice" | "bill", id: string, amount: number, paidAmount: number) => {
    const outstanding = amount - paidAmount;
    setPaymentTarget({ type, id, outstanding });
    setPaymentForm({ amount: String(outstanding), method: "bank_transfer", reference: "" });
    setPaymentError("");
    setShowPayment(true);
  };

  const handleRecordPayment = async () => {
    if (!paymentTarget || !paymentForm.amount) return;
    setPaymentError("");
    const paymentAmount = parseFloat(paymentForm.amount);
    if (paymentAmount > paymentTarget.outstanding) { setPaymentError(`Amount exceeds outstanding of ${formatAmount(paymentTarget.outstanding)}`); return; }
    if (paymentAmount <= 0) { setPaymentError("Amount must be > 0"); return; }
    try {
      if (paymentTarget.type === "invoice") {
        await recordInvoicePayment(paymentTarget.id, { amount: paymentAmount, paidOn: new Date(), method: paymentForm.method, reference: paymentForm.reference || undefined, createdBy: currentUser.employeeId || currentUser.user?.id });
      } else {
        await recordVendorPayment(paymentTarget.id, { amount: paymentAmount, paidOn: new Date(), method: paymentForm.method, reference: paymentForm.reference || undefined });
      }
      setShowPayment(false); setPaymentTarget(null);
    } catch (err: any) { setPaymentError(err.message || "Payment failed"); }
  };

  // ── Company settings ──────────────────────────────────────────────────────

  const openSettings = () => { setSettingsForm({ ...coSettings }); setSettingsError(""); setShowSettings(true); };

  const handleSaveSettings = async () => {
    setSettingsSaving(true); setSettingsError("");
    try { await saveCoSettings(settingsForm); setShowSettings(false); }
    catch (err: any) { setSettingsError(err.message || "Failed to save settings"); }
    finally { setSettingsSaving(false); }
  };

  // ── Guards ────────────────────────────────────────────────────────────────

  if (loading) return (
    <div className="space-y-6 p-6 animate-pulse">
      <div className="h-8 bg-gray-200 rounded w-48" />
      <div className="grid grid-cols-3 gap-4">
        {[0,1,2].map(i => <div key={i} className="h-24 bg-gray-200 rounded-xl" />)}
      </div>
      <div className="h-64 bg-gray-200 rounded-xl" />
    </div>
  );

  if (!currentUser.loading && !canViewFinance) {
    return (
      <div className="p-12 text-center">
        <ShieldAlert className="h-12 w-12 text-gray-300 mx-auto mb-4" />
        <h2 className="text-lg font-semibold text-gray-900">Access Denied</h2>
        <p className="text-sm text-gray-500 mt-1">You don&apos;t have permission to view financial data.</p>
      </div>
    );
  }

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Finance</h1>
          <p className="text-sm text-gray-500">Track invoices, payments, and cash flow</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => { setSendingBulkReminder(true); sendPaymentReminder().finally(() => setSendingBulkReminder(false)); }} disabled={sendingBulkReminder} className="text-xs">
            <Bell className="mr-1.5 h-3.5 w-3.5" />
            {sendingBulkReminder ? "Sending..." : "Send All Reminders"}
          </Button>
          <Button variant="outline" size="sm" onClick={openSettings} className="text-xs">
            <Settings2 className="mr-1.5 h-3.5 w-3.5" /> Invoice Settings
          </Button>
          {canManageInvoices && activeTab === "invoices" && (
            <Button className="bg-[#0F172A] hover:bg-[#1E293B] text-white" onClick={openCreateInvoice}>
              <Plus className="mr-2 h-4 w-4" /> Invoice
            </Button>
          )}
          {canManageInvoices && activeTab === "bills" && (
            <Button className="bg-orange-600 hover:bg-orange-700 text-white" onClick={() => { setBillForm(defaultBillForm()); setBillError(""); setShowCreateBill(true); }}>
              <Plus className="mr-2 h-4 w-4" /> Vendor Bill
            </Button>
          )}
        </div>
      </div>

      {/* Stats — 6 cards */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-3">
        <Card className="border-none shadow-sm bg-green-50/40">
          <CardHeader className="pb-2"><CardTitle className="text-[10px] font-bold text-green-500 uppercase tracking-wider flex items-center gap-1"><TrendingUp className="h-3 w-3" /> Total Receivable</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold text-green-700">{formatAmount(stats.totalReceivable)}</div></CardContent>
        </Card>
        <Card className="border-none shadow-sm bg-red-50/40">
          <CardHeader className="pb-2"><CardTitle className="text-[10px] font-bold text-red-400 uppercase tracking-wider flex items-center gap-1"><AlertTriangle className="h-3 w-3" /> Overdue</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold text-red-600">{formatAmount(stats.overdueReceivable)}</div></CardContent>
        </Card>
        <Card className="border-none shadow-sm bg-blue-50/40">
          <CardHeader className="pb-2"><CardTitle className="text-[10px] font-bold text-blue-400 uppercase tracking-wider flex items-center gap-1"><DollarSign className="h-3 w-3" /> Amount Paid</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold text-blue-700">{formatAmount(invoices.reduce((s, i) => s + i.paidAmount, 0))}</div></CardContent>
        </Card>
        <Card className="border-none shadow-sm bg-amber-50/40">
          <CardHeader className="pb-2"><CardTitle className="text-[10px] font-bold text-amber-500 uppercase tracking-wider flex items-center gap-1"><TrendingDown className="h-3 w-3" /> Total Payable</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold text-amber-700">{formatAmount(stats.totalPayable)}</div></CardContent>
        </Card>
        <Card className="border-none shadow-sm bg-orange-50/40">
          <CardHeader className="pb-2"><CardTitle className="text-[10px] font-bold text-orange-400 uppercase tracking-wider flex items-center gap-1"><AlertTriangle className="h-3 w-3" /> Overdue Payable</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold text-orange-600">{formatAmount(stats.overduePayable)}</div></CardContent>
        </Card>
        <Card className="border-none shadow-sm bg-slate-50/60">
          <CardHeader className="pb-2"><CardTitle className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1"><Wallet className="h-3 w-3" /> Net Position</CardTitle></CardHeader>
          <CardContent>
            <div className={cn("text-2xl font-bold", stats.netPosition >= 0 ? "text-slate-700" : "text-red-600")}>
              {stats.netPosition >= 0 ? "" : "–"}{formatAmount(Math.abs(stats.netPosition))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-gray-200">
        {([
          { id: "invoices", label: "Invoices", count: invoices.length, icon: <FileText className="h-3.5 w-3.5" /> },
          { id: "bills",    label: "Vendor Bills", count: vendorBills.length, icon: <Receipt className="h-3.5 w-3.5" /> },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "flex items-center gap-2 px-5 py-3 text-sm font-medium border-b-2 transition-colors -mb-px",
              activeTab === tab.id
                ? "border-[#0F172A] text-[#0F172A]"
                : "border-transparent text-gray-500 hover:text-gray-700"
            )}
          >
            {tab.icon}
            {tab.label}
            <span className={cn(
              "text-[10px] font-bold px-1.5 py-0.5 rounded-full",
              activeTab === tab.id ? "bg-[#0F172A] text-white" : "bg-gray-100 text-gray-500"
            )}>
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* ── Invoices Tab ──────────────────────────────────────────────────── */}
      {activeTab === "invoices" && (
        <Card className="border-none shadow-sm overflow-hidden">
          <CardContent className="p-0">
            {invoices.length === 0 ? (
              <div className="p-12 text-center">
                <FileText className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                <p className="text-gray-500">No invoices yet</p>
                {canManageInvoices && <Button variant="outline" className="mt-3" onClick={openCreateInvoice}><Plus className="mr-2 h-4 w-4" /> Create First Invoice</Button>}
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-gray-50/50 hover:bg-transparent">
                    {["Invoice #", "Client", "Amount", "Paid", "Status", "Due Date", "Actions"].map((h) => (
                      <TableHead key={h} className="text-[10px] font-bold text-gray-400 uppercase">{h}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoices.map((inv) => (
                    <TableRow key={inv.id}>
                      <TableCell className="font-mono font-medium text-gray-900">{inv.invoiceNumber}</TableCell>
                      <TableCell>
                        <div className="font-medium text-gray-900">{inv.clientName}</div>
                        {inv.description && <div className="text-xs text-gray-500 truncate max-w-[150px]">{inv.description}</div>}
                      </TableCell>
                      <TableCell className="font-bold text-gray-900">{formatAmount(inv.amount)}</TableCell>
                      <TableCell className="text-gray-600">{formatAmount(inv.paidAmount)}</TableCell>
                      <TableCell>
                        <Badge className={cn("text-[10px] capitalize border-none", INVOICE_STATUS_COLORS[inv.status])}>{inv.status}</Badge>
                      </TableCell>
                      <TableCell className="text-gray-500 text-sm">{formatDate(inv.dueDate)}</TableCell>
                      <TableCell>
                        <div className="flex gap-1.5 flex-wrap">
                          {inv.status === "draft" && canManageInvoices && (
                            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => updateInvoiceStatus(inv.id, "sent")}>Send</Button>
                          )}
                          {inv.status !== "paid" && canManageInvoices && (
                            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => openPaymentDialog("invoice", inv.id, inv.amount, inv.paidAmount)}>Record Payment</Button>
                          )}
                          {(inv.status === "overdue" || inv.status === "sent" || inv.status === "partial") && (
                            <Button size="sm" variant="outline" className="h-7 text-xs text-orange-600 border-orange-200 hover:bg-orange-50"
                              onClick={() => { setSendingReminder(inv.id); sendPaymentReminder({ type: "invoice", id: inv.id }).finally(() => setSendingReminder(null)); }}
                              disabled={sendingReminder === inv.id}>
                              <Mail className="h-3 w-3 mr-1" />{sendingReminder === inv.id ? "..." : "Remind"}
                            </Button>
                          )}
                          <Button size="sm" variant="outline" className="h-7 text-xs text-indigo-600 border-indigo-200 hover:bg-indigo-50"
                            onClick={async () => { setDownloadingPdf(inv.id); try { await generateInvoicePDF(inv, coSettings.companyName, coSettings); } catch (e) { console.error(e); } finally { setDownloadingPdf(null); } }}
                            disabled={downloadingPdf === inv.id}>
                            <Download className="h-3 w-3 mr-1" />{downloadingPdf === inv.id ? "..." : "PDF"}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* ── Vendor Bills Tab ──────────────────────────────────────────────── */}
      {activeTab === "bills" && (
        <Card className="border-none shadow-sm overflow-hidden">
          <CardContent className="p-0">
            {vendorBills.length === 0 ? (
              <div className="p-12 text-center">
                <Receipt className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                <p className="text-gray-500">No vendor bills yet</p>
                {canManageInvoices && (
                  <Button variant="outline" className="mt-3" onClick={() => { setBillForm(defaultBillForm()); setBillError(""); setShowCreateBill(true); }}>
                    <Plus className="mr-2 h-4 w-4" /> Add First Bill
                  </Button>
                )}
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-gray-50/50 hover:bg-transparent">
                    {["Vendor", "Project", "Amount", "Paid", "Outstanding", "Status", "Due Date", "Actions"].map((h) => (
                      <TableHead key={h} className="text-[10px] font-bold text-gray-400 uppercase">{h}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vendorBills.map((bill) => (
                    <TableRow key={bill.id}>
                      <TableCell>
                        <div className="font-medium text-gray-900">{bill.vendorName}</div>
                        {bill.description && <div className="text-xs text-gray-500 truncate max-w-[130px]">{bill.description}</div>}
                      </TableCell>
                      <TableCell className="text-gray-600 text-sm">{bill.projectId || "—"}</TableCell>
                      <TableCell className="font-bold text-gray-900">{formatAmount(bill.amount)}</TableCell>
                      <TableCell className="text-gray-600">{formatAmount(bill.paidAmount)}</TableCell>
                      <TableCell className="font-semibold text-orange-600">{formatAmount(bill.amount - bill.paidAmount)}</TableCell>
                      <TableCell>
                        <Badge className={cn("text-[10px] capitalize border-none", BILL_STATUS_COLORS[bill.status] ?? "bg-gray-100 text-gray-600")}>{bill.status}</Badge>
                      </TableCell>
                      <TableCell className="text-gray-500 text-sm">{formatDate(bill.dueDate)}</TableCell>
                      <TableCell>
                        <div className="flex gap-1.5 flex-wrap">
                          {bill.status !== "paid" && canManageInvoices && (
                            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => openPaymentDialog("bill", bill.id, bill.amount, bill.paidAmount)}>
                              Record Payment
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* ── Create Invoice Dialog ──────────────────────────────────────────── */}
      <Dialog open={showCreateInvoice} onOpenChange={setShowCreateInvoice}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto p-0">
          <div className="sticky top-0 z-10 bg-white border-b px-6 py-4">
            <h3 className="text-lg font-semibold text-gray-900">Create Invoice</h3>
          </div>

          <div className="px-6 py-5 space-y-6">
            {invoiceError && <div className="text-sm text-red-600 bg-red-50 border border-red-200 p-3 rounded-lg">{invoiceError}</div>}

            {/* Type toggle */}
            <div className="flex rounded-lg border overflow-hidden w-fit">
              {(["project", "standalone"] as const).map((t) => (
                <button key={t}
                  className={cn("px-4 py-2 text-sm font-medium transition-colors", t !== "project" && "border-l",
                    invoiceForm.invoiceType === t ? "bg-[#0F172A] text-white" : "bg-white text-gray-600 hover:bg-gray-50")}
                  onClick={() => setInvoiceForm({ ...defaultInvoiceForm(), invoiceType: t, notes: coSettings.defaultNotes || "", bankName: coSettings.defaultBankName || "", accountNo: coSettings.defaultAccountNo || "", ifsc: coSettings.defaultIfsc || "", branch: coSettings.defaultBranch || "", upi: coSettings.defaultUpi || "", showBankDetails: !!(coSettings.defaultBankName && coSettings.defaultAccountNo) })}>
                  {t === "project" ? "Project Invoice" : "Standalone Invoice"}
                </button>
              ))}
            </div>

            {/* Section A — Client */}
            <section>
              <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">
                {invoiceForm.invoiceType === "project" ? "Client & Project" : "Client Details"}
              </h4>
              <div className="grid grid-cols-2 gap-3">
                {invoiceForm.invoiceType === "project" && (
                  <div className="col-span-2">
                    <Select value={invoiceForm.projectId} onValueChange={(val) => { const p = projects.find((pr) => pr.id === val); setInvoiceForm({ ...invoiceForm, projectId: val, clientName: p?.clientName || "" }); }}>
                      <SelectTrigger className="text-sm"><SelectValue placeholder="Select Project *" /></SelectTrigger>
                      <SelectContent>{projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.projectName || `${p.clientName} – Project`}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                )}
                <Input placeholder="Client Name *" value={invoiceForm.clientName} onChange={(e) => setInvoiceForm({ ...invoiceForm, clientName: e.target.value })} />
                <Input placeholder="Client GSTIN (optional)" value={invoiceForm.clientGstin} onChange={(e) => setInvoiceForm({ ...invoiceForm, clientGstin: e.target.value })} />
                <div className="col-span-2">
                  <Textarea placeholder="Client Address (optional)" rows={2} value={invoiceForm.clientAddress} onChange={(e) => setInvoiceForm({ ...invoiceForm, clientAddress: e.target.value })} className="text-sm resize-none" />
                </div>
              </div>
            </section>

            {/* Section B — Invoice Info */}
            <section>
              <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Invoice Info</h4>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-gray-500 mb-1 block">Invoice Date</label>
                  <Input type="date" value={invoiceForm.invoiceDate} onChange={(e) => setInvoiceForm({ ...invoiceForm, invoiceDate: e.target.value })} />
                </div>
                <div>
                  <label className="text-xs text-gray-500 mb-1 block">Due Date *</label>
                  <Input type="date" value={invoiceForm.dueDate} onChange={(e) => setInvoiceForm({ ...invoiceForm, dueDate: e.target.value })} />
                </div>
              </div>
            </section>

            {/* Section C — Line Items */}
            <section>
              <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Line Items</h4>
              <div className="border rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-3 py-2 text-left text-[10px] font-bold text-gray-400 uppercase w-6">#</th>
                      <th className="px-3 py-2 text-left text-[10px] font-bold text-gray-400 uppercase">Description</th>
                      <th className="px-3 py-2 text-left text-[10px] font-bold text-gray-400 uppercase w-16">Qty</th>
                      <th className="px-3 py-2 text-left text-[10px] font-bold text-gray-400 uppercase w-24">Unit</th>
                      <th className="px-3 py-2 text-left text-[10px] font-bold text-gray-400 uppercase w-28">Rate (₹)</th>
                      <th className="px-3 py-2 text-right text-[10px] font-bold text-gray-400 uppercase w-28">Amount</th>
                      <th className="w-8"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoiceForm.lineItems.map((li, idx) => (
                      <tr key={idx} className="border-t">
                        <td className="px-3 py-1.5 text-gray-400 text-xs">{idx + 1}</td>
                        <td className="px-2 py-1"><Input placeholder="e.g. Modular Kitchen Design" value={li.description} onChange={(e) => updateLineItem(idx, "description", e.target.value)} className="h-8 text-xs border-0 shadow-none focus-visible:ring-0 px-1" /></td>
                        <td className="px-2 py-1"><Input type="number" min="0" value={li.qty || ""} onChange={(e) => updateLineItem(idx, "qty", e.target.value)} className="h-8 text-xs border-0 shadow-none focus-visible:ring-0 px-1 w-14" /></td>
                        <td className="px-2 py-1">
                          <Select value={li.unit} onValueChange={(val) => updateLineItem(idx, "unit", val)}>
                            <SelectTrigger className="h-8 text-xs border-0 shadow-none focus-visible:ring-0 px-1"><SelectValue /></SelectTrigger>
                            <SelectContent>{UNIT_OPTIONS.map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
                          </Select>
                        </td>
                        <td className="px-2 py-1"><Input type="number" min="0" placeholder="0" value={li.rate || ""} onChange={(e) => updateLineItem(idx, "rate", e.target.value)} className="h-8 text-xs border-0 shadow-none focus-visible:ring-0 px-1" /></td>
                        <td className="px-3 py-1.5 text-right text-sm font-medium text-gray-700">₹{(li.qty * li.rate).toLocaleString("en-IN")}</td>
                        <td className="px-1 py-1">
                          {invoiceForm.lineItems.length > 1 && (
                            <button onClick={() => removeLineItem(idx)} className="text-gray-300 hover:text-red-400 transition-colors p-1"><Trash2 className="h-3.5 w-3.5" /></button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="px-3 py-2 border-t bg-gray-50/50">
                  <Button variant="ghost" size="sm" className="h-7 text-xs text-blue-600" onClick={addLineItem}><Plus className="h-3 w-3 mr-1" /> Add Item</Button>
                </div>
              </div>
            </section>

            {/* Section D — Taxes */}
            <section>
              <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Taxes & Totals</h4>
              <div className="flex gap-6">
                <div className="flex-1 space-y-3">
                  <div className="flex items-center gap-3">
                    <label className="text-sm text-gray-600 w-24">Tax Type</label>
                    <div className="flex rounded-lg border overflow-hidden">
                      {(["cgst_sgst", "igst"] as const).map((t) => (
                        <button key={t} className={cn("px-3 py-1.5 text-xs font-medium transition-colors", t === "igst" && "border-l", invoiceForm.taxType === t ? "bg-[#0F172A] text-white" : "bg-white text-gray-600 hover:bg-gray-50")} onClick={() => setInvoiceForm({ ...invoiceForm, taxType: t })}>
                          {t === "cgst_sgst" ? "CGST + SGST" : "IGST"}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="text-sm text-gray-600 w-24">Tax %</label>
                    <Input type="number" min="0" max="100" value={invoiceForm.taxPercent} onChange={(e) => setInvoiceForm({ ...invoiceForm, taxPercent: Number(e.target.value) || 0 })} className="w-20 h-8 text-sm" />
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="text-sm text-gray-600 w-24">Discount (₹)</label>
                    <Input type="number" min="0" placeholder="0" value={invoiceForm.discount || ""} onChange={(e) => setInvoiceForm({ ...invoiceForm, discount: Number(e.target.value) || 0 })} className="w-28 h-8 text-sm" />
                  </div>
                </div>
                <div className="w-60 bg-gray-50 rounded-lg p-4 space-y-2 text-sm">
                  <div className="flex justify-between text-gray-600"><span>Subtotal</span><span>₹{subtotal.toLocaleString("en-IN")}</span></div>
                  {invoiceForm.taxType === "cgst_sgst" ? (
                    <>
                      <div className="flex justify-between text-gray-600"><span>CGST ({invoiceForm.taxPercent / 2}%)</span><span>₹{(taxAmount / 2).toLocaleString("en-IN")}</span></div>
                      <div className="flex justify-between text-gray-600"><span>SGST ({invoiceForm.taxPercent / 2}%)</span><span>₹{(taxAmount / 2).toLocaleString("en-IN")}</span></div>
                    </>
                  ) : (
                    <div className="flex justify-between text-gray-600"><span>IGST ({invoiceForm.taxPercent}%)</span><span>₹{taxAmount.toLocaleString("en-IN")}</span></div>
                  )}
                  {invoiceForm.discount > 0 && <div className="flex justify-between text-red-500"><span>Discount</span><span>– ₹{invoiceForm.discount.toLocaleString("en-IN")}</span></div>}
                  <div className="border-t pt-2 flex justify-between font-bold text-gray-900 text-base"><span>Grand Total</span><span>₹{grandTotal.toLocaleString("en-IN")}</span></div>
                </div>
              </div>
            </section>

            {/* Section E — Notes */}
            <section>
              <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Notes (optional)</h4>
              <Textarea placeholder="Notes / Payment terms (e.g. Payment due within 30 days)" rows={2} value={invoiceForm.notes} onChange={(e) => setInvoiceForm({ ...invoiceForm, notes: e.target.value })} className="text-sm resize-none" />
            </section>

            {/* Section F — Bank Details */}
            <section>
              <button
                className="flex items-center gap-2 text-xs font-bold text-gray-400 uppercase tracking-wider hover:text-gray-600 transition-colors w-full text-left"
                onClick={() => setInvoiceForm({ ...invoiceForm, showBankDetails: !invoiceForm.showBankDetails })}
              >
                {invoiceForm.showBankDetails ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                Bank Details
                <span className="text-gray-300 font-normal normal-case tracking-normal ml-1">(optional — appears on PDF)</span>
              </button>

              {invoiceForm.showBankDetails && (
                <div className="grid grid-cols-2 gap-3 mt-3">
                  <Input placeholder="Bank Name" value={invoiceForm.bankName} onChange={(e) => setInvoiceForm({ ...invoiceForm, bankName: e.target.value })} />
                  <Input placeholder="Account No." value={invoiceForm.accountNo} onChange={(e) => setInvoiceForm({ ...invoiceForm, accountNo: e.target.value })} />
                  <Input placeholder="IFSC Code" value={invoiceForm.ifsc} onChange={(e) => setInvoiceForm({ ...invoiceForm, ifsc: e.target.value })} />
                  <Input placeholder="Branch" value={invoiceForm.branch} onChange={(e) => setInvoiceForm({ ...invoiceForm, branch: e.target.value })} />
                  <Input placeholder="UPI ID (optional)" value={invoiceForm.upi} onChange={(e) => setInvoiceForm({ ...invoiceForm, upi: e.target.value })} className="col-span-2" />
                </div>
              )}
            </section>
          </div>

          <div className="sticky bottom-0 bg-white border-t px-6 py-4 flex justify-between items-center">
            <div className="text-sm text-gray-500">Grand Total: <span className="font-bold text-gray-900 text-base">₹{grandTotal.toLocaleString("en-IN")}</span></div>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setShowCreateInvoice(false)}>Cancel</Button>
              <Button className="bg-[#0F172A] hover:bg-[#1E293B]" onClick={handleCreateInvoice}>Create Invoice</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Create Vendor Bill Dialog ──────────────────────────────────────── */}
      <Dialog open={showCreateBill} onOpenChange={setShowCreateBill}>
        <DialogContent className="max-w-md">
          <div className="p-6 space-y-4">
            <h3 className="text-lg font-semibold text-gray-900">Add Vendor Bill</h3>
            {billError && <div className="text-sm text-red-600 bg-red-50 border border-red-200 p-3 rounded-lg">{billError}</div>}

            <div>
              <label className="text-xs text-gray-500 mb-1 block">Project *</label>
              <Select value={billForm.projectId} onValueChange={(val) => setBillForm({ ...billForm, projectId: val })}>
                <SelectTrigger className="text-sm"><SelectValue placeholder="Select Project" /></SelectTrigger>
                <SelectContent>{projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.projectName || p.clientName}</SelectItem>)}</SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-xs text-gray-500 mb-1 block">Vendor Name *</label>
              <Input placeholder="e.g. Sharma Electricals" value={billForm.vendorName} onChange={(e) => setBillForm({ ...billForm, vendorName: e.target.value })} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-gray-500 mb-1 block">Amount (₹) *</label>
                <Input type="number" min="0" placeholder="0" value={billForm.amount} onChange={(e) => setBillForm({ ...billForm, amount: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-gray-500 mb-1 block">Due Date *</label>
                <Input type="date" value={billForm.dueDate} onChange={(e) => setBillForm({ ...billForm, dueDate: e.target.value })} />
              </div>
            </div>

            <div>
              <label className="text-xs text-gray-500 mb-1 block">Category</label>
              <Select value={billForm.category} onValueChange={(val) => setBillForm({ ...billForm, category: val })}>
                <SelectTrigger className="text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>{BILL_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-xs text-gray-500 mb-1 block">Description (optional)</label>
              <Textarea placeholder="e.g. Electrical wiring — 2nd floor" rows={2} value={billForm.description} onChange={(e) => setBillForm({ ...billForm, description: e.target.value })} className="text-sm resize-none" />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setShowCreateBill(false)}>Cancel</Button>
              <Button className="bg-orange-600 hover:bg-orange-700 text-white" onClick={handleCreateBill} disabled={savingBill}>
                {savingBill ? "Saving..." : "Add Bill"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Invoice Settings Dialog ────────────────────────────────────────── */}
      <Dialog open={showSettings} onOpenChange={setShowSettings}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto p-0">
          <div className="sticky top-0 z-10 bg-white border-b px-6 py-4">
            <h3 className="text-lg font-semibold text-gray-900">Invoice Settings</h3>
            <p className="text-xs text-gray-500 mt-0.5">These details appear on every PDF invoice</p>
          </div>

          <div className="px-6 py-5 space-y-6">
            {settingsError && <div className="text-sm text-red-600 bg-red-50 border border-red-200 p-3 rounded-lg">{settingsError}</div>}

            <section>
              <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Company Identity</h4>
              <div className="space-y-3">
                <div>
                  <label className="text-xs text-gray-500 mb-1 block">Logo URL</label>
                  <Input placeholder="https://res.cloudinary.com/... or any image URL" value={settingsForm.logoUrl} onChange={(e) => setSettingsForm({ ...settingsForm, logoUrl: e.target.value })} />
                  {settingsForm.logoUrl && (
                    <div className="mt-2 flex items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={settingsForm.logoUrl} alt="Logo preview" className="h-12 w-auto object-contain border rounded p-1 bg-gray-50" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                      <span className="text-xs text-gray-400">Preview</span>
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input placeholder="Company Name *" value={settingsForm.companyName} onChange={(e) => setSettingsForm({ ...settingsForm, companyName: e.target.value })} />
                  <Input placeholder="Tagline (e.g. Interior Design Studio)" value={settingsForm.companyTagline} onChange={(e) => setSettingsForm({ ...settingsForm, companyTagline: e.target.value })} />
                </div>
                <Textarea placeholder="Company Address" rows={2} value={settingsForm.companyAddress} onChange={(e) => setSettingsForm({ ...settingsForm, companyAddress: e.target.value })} className="text-sm resize-none" />
                <Input placeholder="City, State, Country (e.g. Hyderabad, Telangana, India)" value={settingsForm.companyCity} onChange={(e) => setSettingsForm({ ...settingsForm, companyCity: e.target.value })} />
              </div>
            </section>

            <section>
              <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Contact & Compliance</h4>
              <div className="grid grid-cols-2 gap-3">
                <Input placeholder="Phone" value={settingsForm.companyPhone} onChange={(e) => setSettingsForm({ ...settingsForm, companyPhone: e.target.value })} />
                <Input placeholder="Email" value={settingsForm.companyEmail} onChange={(e) => setSettingsForm({ ...settingsForm, companyEmail: e.target.value })} />
                <Input placeholder="GSTIN" value={settingsForm.companyGstin} onChange={(e) => setSettingsForm({ ...settingsForm, companyGstin: e.target.value })} />
                <Input placeholder="Website (optional)" value={settingsForm.companyWebsite} onChange={(e) => setSettingsForm({ ...settingsForm, companyWebsite: e.target.value })} />
              </div>
            </section>

            <section>
              <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Default Bank Details</h4>
              <p className="text-xs text-gray-400 mb-3">Pre-filled in every new invoice (can be changed per invoice)</p>
              <div className="grid grid-cols-2 gap-3">
                <Input placeholder="Bank Name" value={settingsForm.defaultBankName} onChange={(e) => setSettingsForm({ ...settingsForm, defaultBankName: e.target.value })} />
                <Input placeholder="Account No." value={settingsForm.defaultAccountNo} onChange={(e) => setSettingsForm({ ...settingsForm, defaultAccountNo: e.target.value })} />
                <Input placeholder="IFSC Code" value={settingsForm.defaultIfsc} onChange={(e) => setSettingsForm({ ...settingsForm, defaultIfsc: e.target.value })} />
                <Input placeholder="Branch" value={settingsForm.defaultBranch} onChange={(e) => setSettingsForm({ ...settingsForm, defaultBranch: e.target.value })} />
                <Input placeholder="UPI ID (optional)" value={settingsForm.defaultUpi} onChange={(e) => setSettingsForm({ ...settingsForm, defaultUpi: e.target.value })} className="col-span-2" />
              </div>
            </section>

            <section>
              <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Default Notes / Terms</h4>
              <p className="text-xs text-gray-400 mb-3">Pre-filled in every new invoice</p>
              <Textarea placeholder="e.g. Payment due within 30 days. Thank you for your business." rows={3} value={settingsForm.defaultNotes} onChange={(e) => setSettingsForm({ ...settingsForm, defaultNotes: e.target.value })} className="text-sm resize-none" />
            </section>
          </div>

          <div className="sticky bottom-0 bg-white border-t px-6 py-4 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowSettings(false)}>Cancel</Button>
            <Button className="bg-[#0F172A] hover:bg-[#1E293B]" onClick={handleSaveSettings} disabled={settingsSaving}>
              {settingsSaving ? "Saving..." : "Save Settings"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Record Payment Dialog ─────────────────────────────────────────── */}
      <Dialog open={showPayment} onOpenChange={setShowPayment}>
        <DialogContent className="max-w-sm">
          <div className="space-y-4 p-4">
            <h3 className="font-semibold text-gray-900">Record Payment</h3>
            {paymentTarget && <p className="text-sm text-gray-500">Outstanding: {formatAmount(paymentTarget.outstanding)}</p>}
            {paymentError && <div className="text-sm text-red-600 bg-red-50 p-2 rounded">{paymentError}</div>}
            <Input type="number" placeholder="Payment Amount (₹)" value={paymentForm.amount} onChange={(e) => { setPaymentForm({ ...paymentForm, amount: e.target.value }); setPaymentError(""); }} />
            <Select value={paymentForm.method} onValueChange={(val) => setPaymentForm({ ...paymentForm, method: val as Payment["method"] })}>
              <SelectTrigger className="text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>{PAYMENT_METHODS.map((m) => <SelectItem key={m} value={m} className="capitalize">{m.replace(/_/g, " ")}</SelectItem>)}</SelectContent>
            </Select>
            <Input placeholder="Reference # (optional)" value={paymentForm.reference} onChange={(e) => setPaymentForm({ ...paymentForm, reference: e.target.value })} />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setShowPayment(false)}>Cancel</Button>
              <Button className="bg-[#0F172A]" onClick={handleRecordPayment}>Record Payment</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

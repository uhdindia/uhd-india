"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase/client";
import { getEmployeeSession, clearEmployeeSession } from "@/lib/employeeSession";
import {
  Loader2, LogOut, TrendingUp, TrendingDown, AlertCircle, IndianRupee,
  CheckCircle, Bell, Wallet, Building2, Plus, Trash2, FileText, Receipt,
  LayoutDashboard, ChevronRight, Phone, Mail, MapPin, X, RefreshCw,
  ChevronDown, ChevronUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

// ─── Types ────────────────────────────────────────────────────────────────────
type Section = "dashboard" | "projects" | "invoices" | "bills" | "cashflow";

interface AccountantInfo { id: string; name: string; email: string; tenantId: string; }

interface ProjectRow {
  id: string; name: string; clientName: string; clientEmail: string | null;
  clientPhone: string | null; clientCity: string | null; projectType: string | null;
  status: string; budget: number; startDate: string | null; endDate: string | null;
  healthStatus: string; progress: number; createdAt: string | null;
}
interface InvoiceRow {
  id: string; projectId: string; projectName: string; clientName: string;
  invoiceNumber: string; amount: number; paidAmount: number; outstanding: number;
  status: string; dueDate: string | null; createdAt: string | null;
}
interface BillRow {
  id: string; projectId: string; projectName: string; vendorName: string;
  amount: number; paidAmount: number; outstanding: number; status: string;
  dueDate: string | null; category?: string;
}
interface Stats {
  totalReceivable: number; overdueReceivable: number;
  totalPayable: number; overduePayable: number; netPosition: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
function fmt(d?: string | null) {
  if (!d) return "—";
  const dt = new Date(d);
  return isNaN(dt.getTime()) ? "—" : `${dt.getDate()} ${MONTHS[dt.getMonth()]} ${dt.getFullYear()}`;
}
function fmtAmt(n: number) {
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(1)}Cr`;
  if (n >= 100000)   return `₹${(n / 100000).toFixed(1)}L`;
  if (n >= 1000)     return `₹${Math.round(n / 1000)}K`;
  return `₹${n.toLocaleString("en-IN")}`;
}
function autoInvNum() {
  const d = new Date();
  return `INV-${d.getFullYear()}${String(d.getMonth()+1).padStart(2,"0")}${String(d.getDate()).padStart(2,"0")}-${String(Math.floor(Math.random()*900)+100)}`;
}
function todayStr() { return new Date().toISOString().split("T")[0]; }

const STATUS_COLOR: Record<string, string> = {
  draft:"bg-gray-100 text-gray-600", sent:"bg-blue-100 text-blue-700",
  paid:"bg-green-100 text-green-700", overdue:"bg-red-100 text-red-700",
  partial:"bg-amber-100 text-amber-700", pending:"bg-yellow-100 text-yellow-700",
};
const PROJ_STATUS_COLOR: Record<string, string> = {
  planning:"bg-indigo-100 text-indigo-700", in_progress:"bg-blue-100 text-blue-700",
  on_hold:"bg-amber-100 text-amber-700", completed:"bg-green-100 text-green-700",
  cancelled:"bg-red-100 text-red-700",
};
const HEALTH_COLOR: Record<string, string> = {
  on_track:"text-green-600", at_risk:"text-amber-600", delayed:"text-red-600",
};

// ─── Sidebar Nav ──────────────────────────────────────────────────────────────
const NAV: { id: Section; label: string; icon: React.ReactNode }[] = [
  { id: "dashboard", label: "Dashboard",    icon: <LayoutDashboard className="h-4 w-4" /> },
  { id: "projects",  label: "Projects",     icon: <Building2 className="h-4 w-4" /> },
  { id: "invoices",  label: "Invoices",     icon: <FileText className="h-4 w-4" /> },
  { id: "bills",     label: "Vendor Bills", icon: <Receipt className="h-4 w-4" /> },
  { id: "cashflow",  label: "Cash Flow",    icon: <TrendingUp className="h-4 w-4" /> },
];

// ─── Component ────────────────────────────────────────────────────────────────
export default function AccountantDashboard() {
  const router = useRouter();
  const [section, setSection]       = useState<Section>("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [accountant, setAccountant] = useState<AccountantInfo | null>(null);
  const [loading, setLoading]       = useState(true);
  const [projects, setProjects]     = useState<ProjectRow[]>([]);
  const [invoices, setInvoices]     = useState<InvoiceRow[]>([]);
  const [bills, setBills]           = useState<BillRow[]>([]);
  const [stats, setStats]           = useState<Stats | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);
  const tokenRef = useRef<string | null>(null);
  const supabase = getSupabase();

  // ── Filters ───────────────────────────────────────────────────────────────
  const [invFilter, setInvFilter]   = useState("all");
  const [billFilter, setBillFilter] = useState("all");
  const [projSearch, setProjSearch] = useState("");

  // ── Payment dialog ────────────────────────────────────────────────────────
  const [payOpen, setPayOpen]     = useState(false);
  const [payTarget, setPayTarget] = useState<{type:"invoice"|"bill";id:string;max:number;label:string}|null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("bank_transfer");
  const [payRef, setPayRef]       = useState("");
  const [savingPay, setSavingPay] = useState(false);

  // ── Create Invoice dialog ─────────────────────────────────────────────────
  const [invOpen, setInvOpen]               = useState(false);
  const [invInvoiceType, setInvInvoiceType] = useState<"project"|"standalone">("project");
  const [invProjectId, setInvProjectId]     = useState("");
  const [invClient, setInvClient]           = useState("");
  const [invNumber, setInvNumber]           = useState("");
  const [invAddress, setInvAddress]         = useState("");
  const [invGstin, setInvGstin]             = useState("");
  const [invInvoiceDate, setInvInvoiceDate] = useState(new Date().toISOString().split("T")[0]);
  const [invDue, setInvDue]                 = useState("");
  const [invLineItems, setInvLineItems]     = useState<{description:string;qty:number;unit:string;rate:number}[]>([{description:"",qty:1,unit:"nos",rate:0}]);
  const [invTaxType, setInvTaxType]         = useState<"cgst_sgst"|"igst">("cgst_sgst");
  const [invTaxPercent, setInvTaxPercent]   = useState(18);
  const [invDiscount, setInvDiscount]       = useState(0);
  const [invNotes, setInvNotes]             = useState("");
  const [invShowBank, setInvShowBank]       = useState(false);
  const [invBankName, setInvBankName]       = useState("");
  const [invAccountNo, setInvAccountNo]     = useState("");
  const [invIfsc, setInvIfsc]               = useState("");
  const [invBranch, setInvBranch]           = useState("");
  const [invUpi, setInvUpi]                 = useState("");
  const [savingInv, setSavingInv]           = useState(false);
  const [invError, setInvError]             = useState("");

  // ── Create Bill dialog ────────────────────────────────────────────────────
  const [billOpen, setBillOpen]           = useState(false);
  const [billProjectId, setBillProjectId] = useState("");
  const [billVendor, setBillVendor]       = useState("");
  const [billAmount, setBillAmount]       = useState("");
  const [billDue, setBillDue]             = useState("");
  const [billCategory, setBillCategory]   = useState("Materials");
  const [billDesc, setBillDesc]           = useState("");
  const [savingBill, setSavingBill]       = useState(false);
  const [billError, setBillError]         = useState("");

  // ── Reminders ─────────────────────────────────────────────────────────────
  const [sendingReminder, setSendingReminder] = useState<string|null>(null);
  const [reminderDone, setReminderDone]       = useState<string|null>(null);

  // ── Project detail ────────────────────────────────────────────────────────
  const [detailProject, setDetailProject] = useState<ProjectRow | null>(null);

  // ── Data reload (callable anytime) ───────────────────────────────────────
  async function loadData(token: string) {
    const res = await fetch("/api/employee/my-finance", { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return;
    const d = await res.json();
    setInvoices(d.invoices ?? []);
    setBills(d.vendorBills ?? []);
    setStats(d.stats ?? null);
    setProjects(d.projects ?? []);
    setLastRefreshed(new Date());
  }

  async function handleRefresh() {
    const token = await getToken();
    if (!token || refreshing) return;
    setRefreshing(true);
    try { await loadData(token); } catch (e) { console.error(e); }
    finally { setRefreshing(false); }
  }

  // ── Auth + load ───────────────────────────────────────────────────────────
  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) { router.push("/login"); return; }
        tokenRef.current = session.access_token;
        const stored = getEmployeeSession();
        let empData: any = stored;
        if (!empData) {
          const { data } = await supabase.from("employees")
            .select("id,name,email,tenant_id,roles,is_active").eq("auth_uid", session.user.id).single();
          empData = data;
        }
        if (!empData || (!stored && !empData.is_active)) { clearEmployeeSession(); router.push("/login"); return; }
        const roles: string[] = empData.roles ?? [];
        if (!roles.includes("accountant") && !roles.includes("admin") && !roles.includes("owner")) {
          router.push("/employee-dashboard"); return;
        }
        if (!active) return;
        setAccountant({ id: empData.id, name: empData.name ?? "", email: empData.email ?? "", tenantId: empData.tenant_id ?? "" });
        await loadData(session.access_token);
      } catch (e) { console.error(e); }
      finally { if (active) setLoading(false); }
    }
    init();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((ev, s) => {
      if (ev === "SIGNED_OUT") { clearEmployeeSession(); router.push("/login"); }
      else if (ev === "TOKEN_REFRESHED" && s) tokenRef.current = s.access_token;
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []); // eslint-disable-line

  // ── Computed ──────────────────────────────────────────────────────────────
  const cashIn  = invoices.reduce((s, i) => s + i.paidAmount, 0);
  const cashOut = bills.reduce((s, b) => s + b.paidAmount, 0);
  const netCash = cashIn - cashOut;

  // Invoice form totals
  const invSubtotal  = invLineItems.reduce((s, li) => s + li.qty * li.rate, 0);
  const invTaxAmt    = (invSubtotal * invTaxPercent) / 100;
  const invGrandTotal = invSubtotal + invTaxAmt - (invDiscount || 0);

  const overdueInvoices = invoices.filter(i => i.status === "overdue");
  const filteredInvoices = invFilter === "all" ? invoices : invoices.filter(i => i.status === invFilter);
  const filteredBills    = billFilter === "all" ? bills : bills.filter(b => b.status === billFilter);
  const filteredProjects = projects.filter(p =>
    p.name.toLowerCase().includes(projSearch.toLowerCase()) ||
    p.clientName.toLowerCase().includes(projSearch.toLowerCase())
  );

  // ── Token ─────────────────────────────────────────────────────────────────
  async function getToken() {
    if (tokenRef.current) return tokenRef.current;
    const { data: { session } } = await supabase.auth.getSession();
    tokenRef.current = session?.access_token ?? null;
    return tokenRef.current;
  }

  // ── Payment ───────────────────────────────────────────────────────────────
  function openPayDialog(type: "invoice"|"bill", id: string, outstanding: number, label: string) {
    setPayTarget({ type, id, max: outstanding, label });
    setPayAmount(outstanding.toString()); setPayMethod("bank_transfer"); setPayRef(""); setPayOpen(true);
  }
  async function handleRecordPayment() {
    if (!payTarget || !payAmount) return;
    const amount = parseFloat(payAmount);
    if (isNaN(amount) || amount <= 0) return;
    setSavingPay(true);
    try {
      const token = await getToken();
      const res = await fetch("/api/employee/my-finance/payment", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ type: payTarget.type, id: payTarget.id, amount, method: payMethod, reference: payRef || null }),
      });
      const data = await res.json();
      if (!res.ok) return;
      if (payTarget.type === "invoice") {
        setInvoices(prev => prev.map(i => i.id !== payTarget.id ? i : { ...i, paidAmount: data.newPaidAmount, outstanding: Math.max(0, i.amount - data.newPaidAmount), status: data.newStatus }));
      } else {
        setBills(prev => prev.map(b => b.id !== payTarget.id ? b : { ...b, paidAmount: data.newPaidAmount, outstanding: Math.max(0, b.amount - data.newPaidAmount), status: data.newStatus }));
      }
      setPayOpen(false);
    } finally { setSavingPay(false); }
  }

  // ── Create Invoice ────────────────────────────────────────────────────────
  function openInvDialog(projectId?: string) {
    const p = projects.find(p => p.id === projectId) ?? projects[0];
    setInvInvoiceType("project");
    setInvProjectId(p?.id ?? ""); setInvClient(p?.clientName ?? "");
    setInvNumber(autoInvNum());
    setInvAddress(""); setInvGstin("");
    setInvInvoiceDate(new Date().toISOString().split("T")[0]);
    setInvDue("");
    setInvLineItems([{description:"",qty:1,unit:"nos",rate:0}]);
    setInvTaxType("cgst_sgst"); setInvTaxPercent(18); setInvDiscount(0);
    setInvNotes(""); setInvShowBank(false);
    setInvBankName(""); setInvAccountNo(""); setInvIfsc(""); setInvBranch(""); setInvUpi("");
    setInvError("");
    setInvOpen(true);
  }
  async function handleCreateInvoice() {
    if (invInvoiceType === "project" && !invProjectId) { setInvError("Please select a project."); return; }
    if (!invClient) { setInvError("Client name is required."); return; }
    if (!invDue) { setInvError("Due date is required."); return; }
    if (invGrandTotal <= 0) { setInvError("Add at least one line item with a rate."); return; }
    setSavingInv(true); setInvError("");
    try {
      const token = await getToken();
      const lineItemsText = invLineItems.filter(li => li.description).map(li => `${li.description} (${li.qty} ${li.unit} × ₹${li.rate})`).join("; ");
      const res = await fetch("/api/employee/my-finance/invoice", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ project_id: invProjectId || "", client_name: invClient, invoice_number: invNumber, amount: invGrandTotal, due_date: invDue, description: lineItemsText || invNotes || null }),
      });
      const data = await res.json();
      if (!res.ok) { setInvError(data.error || "Failed."); return; }
      const proj = projects.find(p => p.id === invProjectId);
      setInvoices(prev => [{ id: data.invoice.id, projectId: invProjectId, projectName: proj?.name ?? "—", clientName: invClient, invoiceNumber: invNumber, amount: invGrandTotal, paidAmount: 0, outstanding: invGrandTotal, status: "draft", dueDate: invDue, createdAt: new Date().toISOString() }, ...prev]);
      setInvOpen(false);
    } finally { setSavingInv(false); }
  }
  async function handleDeleteInvoice(id: string) {
    if (!confirm("Delete this invoice?")) return;
    const token = await getToken();
    const res = await fetch("/api/employee/my-finance/invoice", { method: "DELETE", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ id }) });
    if (res.ok) setInvoices(prev => prev.filter(i => i.id !== id));
  }

  // ── Create Bill ───────────────────────────────────────────────────────────
  function openBillDialog(projectId?: string) {
    const p = projects.find(p => p.id === projectId) ?? projects[0];
    setBillProjectId(p?.id ?? ""); setBillVendor(""); setBillAmount(""); setBillDue(todayStr()); setBillCategory("Materials"); setBillDesc(""); setBillError("");
    setBillOpen(true);
  }
  async function handleCreateBill() {
    if (!billProjectId || !billVendor || !billAmount || !billDue) { setBillError("Fill all required fields."); return; }
    setSavingBill(true); setBillError("");
    try {
      const token = await getToken();
      const res = await fetch("/api/employee/my-finance/bill", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ project_id: billProjectId, vendor_name: billVendor, amount: parseFloat(billAmount), due_date: billDue, category: billCategory, description: billDesc || null }),
      });
      const data = await res.json();
      if (!res.ok) { setBillError(data.error || "Failed."); return; }
      const proj = projects.find(p => p.id === billProjectId);
      setBills(prev => [{ id: data.bill.id, projectId: billProjectId, projectName: proj?.name ?? "—", vendorName: billVendor, amount: parseFloat(billAmount), paidAmount: 0, outstanding: parseFloat(billAmount), status: "pending", dueDate: billDue, category: billCategory }, ...prev]);
      setBillOpen(false);
    } finally { setSavingBill(false); }
  }
  async function handleDeleteBill(id: string) {
    if (!confirm("Delete this vendor bill?")) return;
    const token = await getToken();
    const res = await fetch("/api/employee/my-finance/bill", { method: "DELETE", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ id }) });
    if (res.ok) setBills(prev => prev.filter(b => b.id !== id));
  }

  // ── Reminder ──────────────────────────────────────────────────────────────
  async function sendReminder(invoiceId: string) {
    if (!accountant || sendingReminder) return;
    setSendingReminder(invoiceId);
    try {
      const token = await getToken();
      await fetch("/api/payment-reminders", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ tenantId: accountant.tenantId, targetType: "invoice", targetId: invoiceId }) });
      setReminderDone(invoiceId); setTimeout(() => setReminderDone(null), 3000);
    } finally { setSendingReminder(null); }
  }

  const handleLogout = async () => { clearEmployeeSession(); void fetch("/api/auth/logout", { method: "POST" }); await supabase.auth.signOut(); router.push("/login"); };

  // ── Loading ───────────────────────────────────────────────────────────────
  if (loading) return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50">
      <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
    </div>
  );
  if (!accountant) return null;

  // ── Section renderers ─────────────────────────────────────────────────────

  function renderDashboard() {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-sm text-gray-500 mt-0.5">Financial overview</p>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {[
            { label: "Total Receivable", value: fmtAmt(stats?.totalReceivable ?? 0), icon: <TrendingUp className="h-4 w-4 text-green-600"/>, bg: "bg-green-50" },
            { label: "Overdue",          value: fmtAmt(stats?.overdueReceivable ?? 0), icon: <AlertCircle className="h-4 w-4 text-red-600"/>, bg: "bg-red-50" },
            { label: "Total Payable",    value: fmtAmt(stats?.totalPayable ?? 0), icon: <TrendingDown className="h-4 w-4 text-amber-600"/>, bg: "bg-amber-50" },
            { label: "Net Position",     value: fmtAmt(Math.abs(stats?.netPosition ?? 0)), icon: <Wallet className="h-4 w-4 text-blue-600"/>, bg: "bg-blue-50", sub: (stats?.netPosition ?? 0) >= 0 ? "Receivable ↑" : "Payable ↓" },
            { label: "Cash Collected",   value: fmtAmt(cashIn), icon: <IndianRupee className="h-4 w-4 text-purple-600"/>, bg: "bg-purple-50" },
          ].map(s => (
            <div key={s.label} className={`${s.bg} rounded-xl p-4`}>
              <div className="flex items-center gap-1.5 mb-1">{s.icon}<p className="text-[11px] text-gray-500">{s.label}</p></div>
              <p className="text-xl font-bold text-gray-900 tabular-nums">{s.value}</p>
              {(s as any).sub && <p className="text-[10px] text-gray-400 mt-0.5">{(s as any).sub}</p>}
            </div>
          ))}
        </div>

        {/* Overdue alert */}
        {overdueInvoices.length > 0 && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4">
            <p className="text-sm font-bold text-red-800 mb-3 flex items-center gap-2"><AlertCircle className="h-4 w-4"/> Overdue Invoices ({overdueInvoices.length})</p>
            <div className="space-y-2">
              {overdueInvoices.slice(0, 5).map(i => {
                const days = i.dueDate ? Math.abs(Math.ceil((new Date(i.dueDate).getTime() - Date.now()) / 86400000)) : 0;
                return (
                  <div key={i.id} className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-lg px-3 py-2 text-sm">
                    <div>
                      <span className="font-medium text-gray-800">{i.clientName}</span>
                      <span className="text-gray-400 text-xs ml-2">{i.projectName}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-gray-900">{fmtAmt(i.outstanding)}</span>
                      <span className="text-xs text-red-600 font-medium">{days}d overdue</span>
                      <button onClick={() => sendReminder(i.id)} disabled={!!sendingReminder} className="text-xs border border-red-200 text-red-700 rounded px-2 py-0.5 hover:bg-red-50 disabled:opacity-50">{sendingReminder === i.id ? "…" : reminderDone === i.id ? "Sent ✓" : "Remind"}</button>
                      <button onClick={() => openPayDialog("invoice", i.id, i.outstanding, i.clientName)} className="text-xs bg-blue-600 text-white rounded px-2 py-0.5 hover:bg-blue-700">Record</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Quick stats grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-gray-200 rounded-xl p-4 cursor-pointer hover:border-blue-300 transition-colors" onClick={() => setSection("projects")}>
            <p className="text-xs text-gray-400 mb-1">My Projects</p>
            <p className="text-3xl font-black text-gray-900">{projects.length}</p>
            <p className="text-xs text-blue-600 mt-2 flex items-center gap-1">View all <ChevronRight className="h-3 w-3"/></p>
          </div>
          <div className="bg-white border border-gray-200 rounded-xl p-4 cursor-pointer hover:border-blue-300 transition-colors" onClick={() => setSection("invoices")}>
            <p className="text-xs text-gray-400 mb-1">Total Invoices</p>
            <p className="text-3xl font-black text-gray-900">{invoices.length}</p>
            <p className="text-xs text-blue-600 mt-2 flex items-center gap-1">{invoices.filter(i=>i.status==="paid").length} paid · {overdueInvoices.length} overdue</p>
          </div>
          <div className="bg-white border border-gray-200 rounded-xl p-4 cursor-pointer hover:border-orange-300 transition-colors" onClick={() => setSection("bills")}>
            <p className="text-xs text-gray-400 mb-1">Vendor Bills</p>
            <p className="text-3xl font-black text-gray-900">{bills.length}</p>
            <p className="text-xs text-orange-600 mt-2 flex items-center gap-1">{bills.filter(b=>b.status==="paid").length} paid · {bills.filter(b=>b.status==="overdue").length} overdue</p>
          </div>
        </div>
      </div>
    );
  }

  function renderProjects() {
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Projects</h1>
            <p className="text-sm text-gray-500 mt-0.5">{projects.length} project{projects.length !== 1 ? "s" : ""} assigned to you</p>
          </div>
          <Input placeholder="Search project or client…" value={projSearch} onChange={e => setProjSearch(e.target.value)} className="w-56 h-9 text-sm" />
        </div>

        {filteredProjects.length === 0 ? (
          <div className="bg-white border border-dashed border-gray-300 rounded-xl p-10 text-center text-gray-400">
            <Building2 className="h-10 w-10 mx-auto mb-2 text-gray-200"/>
            <p className="text-sm">No projects found. Ask admin to assign you as accountant.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredProjects.map(p => {
              const projInvoices = invoices.filter(i => i.projectId === p.id);
              const projBills    = bills.filter(b => b.projectId === p.id);
              const totalInv     = projInvoices.reduce((s, i) => s + i.amount, 0);
              const totalPaidInv = projInvoices.reduce((s, i) => s + i.paidAmount, 0);
              return (
                <div key={p.id} className="bg-white border border-gray-200 rounded-xl overflow-hidden">
                  {/* Project header */}
                  <div className="px-5 py-4 border-b border-gray-100">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="font-bold text-gray-900">{p.name}</h2>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${PROJ_STATUS_COLOR[p.status] ?? "bg-gray-100 text-gray-600"}`}>{p.status.replace("_"," ")}</span>
                          {p.projectType && <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-500">{p.projectType}</span>}
                        </div>
                        <p className={`text-xs font-medium mt-0.5 ${HEALTH_COLOR[p.healthStatus] ?? "text-gray-400"}`}>{p.healthStatus.replace("_"," ")} · {p.progress}% complete</p>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-black text-gray-900">{fmtAmt(p.budget)}</p>
                        <p className="text-[10px] text-gray-400">Project Budget</p>
                      </div>
                    </div>

                    {/* Client info */}
                    <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <p className="text-[10px] text-gray-400 mb-0.5">Client</p>
                        <p className="text-sm font-semibold text-gray-800">{p.clientName}</p>
                      </div>
                      {p.clientPhone && (
                        <div>
                          <p className="text-[10px] text-gray-400 mb-0.5">Phone</p>
                          <a href={`tel:${p.clientPhone}`} className="text-sm text-blue-600 flex items-center gap-1 hover:underline">
                            <Phone className="h-3 w-3"/>{p.clientPhone}
                          </a>
                        </div>
                      )}
                      {p.clientEmail && (
                        <div>
                          <p className="text-[10px] text-gray-400 mb-0.5">Email</p>
                          <a href={`mailto:${p.clientEmail}`} className="text-sm text-blue-600 flex items-center gap-1 hover:underline truncate">
                            <Mail className="h-3 w-3 shrink-0"/><span className="truncate">{p.clientEmail}</span>
                          </a>
                        </div>
                      )}
                      {p.clientCity && (
                        <div>
                          <p className="text-[10px] text-gray-400 mb-0.5">City</p>
                          <p className="text-sm text-gray-700 flex items-center gap-1"><MapPin className="h-3 w-3 text-gray-400"/>{p.clientCity}</p>
                        </div>
                      )}
                    </div>

                    {/* Timeline */}
                    <div className="mt-3 flex items-center gap-6 text-xs text-gray-400">
                      <span>Start: <strong className="text-gray-600">{fmt(p.startDate)}</strong></span>
                      <span>Target: <strong className="text-gray-600">{fmt(p.endDate)}</strong></span>
                    </div>
                  </div>

                  {/* Financial summary row */}
                  <div className="px-5 py-3 bg-gray-50/60 border-b border-gray-100 flex flex-wrap items-center gap-6 text-xs">
                    <div><span className="text-gray-400">Invoiced</span> <strong className="text-gray-800 ml-1">{fmtAmt(totalInv)}</strong></div>
                    <div><span className="text-gray-400">Collected</span> <strong className="text-green-700 ml-1">{fmtAmt(totalPaidInv)}</strong></div>
                    <div><span className="text-gray-400">Outstanding</span> <strong className="text-red-600 ml-1">{fmtAmt(totalInv - totalPaidInv)}</strong></div>
                    <div><span className="text-gray-400">Bills</span> <strong className="text-gray-800 ml-1">{projBills.length}</strong></div>
                    <div className="ml-auto flex gap-2">
                      <button onClick={() => openInvDialog(p.id)} className="text-[11px] bg-blue-600 text-white rounded-md px-3 py-1.5 hover:bg-blue-700 flex items-center gap-1"><Plus className="h-3 w-3"/>Invoice</button>
                      <button onClick={() => openBillDialog(p.id)} className="text-[11px] bg-orange-500 text-white rounded-md px-3 py-1.5 hover:bg-orange-600 flex items-center gap-1"><Plus className="h-3 w-3"/>Bill</button>
                    </div>
                  </div>

                  {/* Project invoices mini table */}
                  {projInvoices.length > 0 && (
                    <div className="px-5 py-3">
                      <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wide mb-2">Invoices ({projInvoices.length})</p>
                      <div className="space-y-1.5">
                        {projInvoices.map(i => (
                          <div key={i.id} className="flex flex-wrap items-center justify-between gap-2 text-sm rounded-lg bg-gray-50 px-3 py-2">
                            <div className="flex items-center gap-3">
                              <span className="font-mono text-xs text-gray-500">{i.invoiceNumber}</span>
                              <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${STATUS_COLOR[i.status] ?? "bg-gray-100 text-gray-600"}`}>{i.status}</span>
                            </div>
                            <div className="flex items-center gap-3 text-xs">
                              <span className="font-bold text-gray-900">{fmtAmt(i.amount)}</span>
                              <span className="text-green-700">Paid: {fmtAmt(i.paidAmount)}</span>
                              <span className="text-red-600">Balance: {fmtAmt(i.outstanding)}</span>
                              <span className="text-gray-400">{fmt(i.dueDate)}</span>
                              {i.outstanding > 0 && <button onClick={() => openPayDialog("invoice", i.id, i.outstanding, i.clientName)} className="bg-blue-600 text-white rounded px-2 py-0.5 hover:bg-blue-700">Record</button>}
                              <button onClick={() => handleDeleteInvoice(i.id)} className="text-gray-300 hover:text-red-400"><Trash2 className="h-3.5 w-3.5"/></button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Project bills mini table */}
                  {projBills.length > 0 && (
                    <div className="px-5 py-3 border-t border-gray-50">
                      <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wide mb-2">Vendor Bills ({projBills.length})</p>
                      <div className="space-y-1.5">
                        {projBills.map(b => (
                          <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 text-sm rounded-lg bg-orange-50/50 px-3 py-2">
                            <div className="flex items-center gap-3">
                              <span className="text-gray-700 font-medium">{b.vendorName}</span>
                              <span className="text-xs text-gray-400">{b.category}</span>
                              <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${STATUS_COLOR[b.status] ?? "bg-gray-100 text-gray-600"}`}>{b.status}</span>
                            </div>
                            <div className="flex items-center gap-3 text-xs">
                              <span className="font-bold text-gray-900">{fmtAmt(b.amount)}</span>
                              <span className="text-red-600">Balance: {fmtAmt(b.outstanding)}</span>
                              <span className="text-gray-400">{fmt(b.dueDate)}</span>
                              {b.outstanding > 0 && <button onClick={() => openPayDialog("bill", b.id, b.outstanding, b.vendorName)} className="bg-orange-500 text-white rounded px-2 py-0.5 hover:bg-orange-600">Record</button>}
                              <button onClick={() => handleDeleteBill(b.id)} className="text-gray-300 hover:text-red-400"><Trash2 className="h-3.5 w-3.5"/></button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  function renderInvoices() {
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Invoices</h1>
            <p className="text-sm text-gray-500 mt-0.5">{invoices.length} total · {invoices.filter(i=>i.status==="paid").length} paid</p>
          </div>
          <Button onClick={() => openInvDialog()} disabled={projects.length === 0} className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5 h-9 text-sm">
            <Plus className="h-4 w-4"/> New Invoice
          </Button>
        </div>

        {/* Filter chips */}
        <div className="flex gap-2 flex-wrap">
          {["all","draft","sent","partial","paid","overdue"].map(f => (
            <button key={f} onClick={() => setInvFilter(f)}
              className={`text-xs px-3 py-1.5 rounded-full border font-medium transition-colors ${invFilter === f ? "bg-blue-600 text-white border-blue-600" : "bg-white text-gray-600 border-gray-200 hover:border-blue-300"}`}>
              {f === "all" ? `All (${invoices.length})` : `${f.charAt(0).toUpperCase()+f.slice(1)} (${invoices.filter(i=>i.status===f).length})`}
            </button>
          ))}
        </div>

        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          {filteredInvoices.length === 0 ? (
            <div className="p-10 text-center text-gray-400">
              <FileText className="h-10 w-10 mx-auto mb-2 text-gray-200"/>
              <p className="text-sm">{invFilter === "all" ? 'No invoices yet — click "New Invoice" to create one' : `No ${invFilter} invoices`}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50">
                    {["Invoice #","Client","Project","Amount","Paid","Balance","Status","Due Date","Actions"].map(h => (
                      <th key={h} className="px-4 py-3 text-left text-[11px] text-gray-400 font-semibold uppercase tracking-wide whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {filteredInvoices.map(i => (
                    <tr key={i.id} className={`hover:bg-gray-50 ${i.status === "overdue" ? "bg-red-50/30" : ""}`}>
                      <td className="px-4 py-3 font-mono text-xs text-gray-500">{i.invoiceNumber}</td>
                      <td className="px-4 py-3 font-semibold text-gray-800 whitespace-nowrap">{i.clientName}</td>
                      <td className="px-4 py-3 text-gray-500 whitespace-nowrap">{i.projectName}</td>
                      <td className="px-4 py-3 font-bold text-gray-900 tabular-nums">{fmtAmt(i.amount)}</td>
                      <td className="px-4 py-3 text-green-700 tabular-nums">{fmtAmt(i.paidAmount)}</td>
                      <td className="px-4 py-3 font-semibold text-red-600 tabular-nums">{fmtAmt(i.outstanding)}</td>
                      <td className="px-4 py-3"><span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${STATUS_COLOR[i.status] ?? "bg-gray-100 text-gray-600"}`}>{i.status}</span></td>
                      <td className={`px-4 py-3 text-xs whitespace-nowrap ${i.status === "overdue" ? "text-red-600 font-semibold" : "text-gray-500"}`}>{fmt(i.dueDate)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          {i.outstanding > 0 && <button onClick={() => openPayDialog("invoice", i.id, i.outstanding, i.clientName)} className="text-[11px] bg-blue-600 text-white rounded-md px-2.5 py-1 hover:bg-blue-700">Record</button>}
                          <button onClick={() => sendReminder(i.id)} disabled={!!sendingReminder} className="text-[11px] border border-gray-200 text-gray-500 rounded-md px-2 py-1 hover:bg-gray-50 disabled:opacity-40">{reminderDone === i.id ? "Sent ✓" : "Remind"}</button>
                          <button onClick={() => handleDeleteInvoice(i.id)} className="text-gray-300 hover:text-red-500 p-0.5"><Trash2 className="h-3.5 w-3.5"/></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  function renderBills() {
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Vendor Bills</h1>
            <p className="text-sm text-gray-500 mt-0.5">{bills.length} total · {fmtAmt(bills.reduce((s,b)=>s+b.outstanding,0))} outstanding</p>
          </div>
          <Button onClick={() => openBillDialog()} disabled={projects.length === 0} className="bg-orange-600 hover:bg-orange-700 text-white gap-1.5 h-9 text-sm">
            <Plus className="h-4 w-4"/> Add Bill
          </Button>
        </div>

        {/* Filter chips */}
        <div className="flex gap-2 flex-wrap">
          {["all","pending","partial","paid","overdue"].map(f => (
            <button key={f} onClick={() => setBillFilter(f)}
              className={`text-xs px-3 py-1.5 rounded-full border font-medium transition-colors ${billFilter === f ? "bg-orange-600 text-white border-orange-600" : "bg-white text-gray-600 border-gray-200 hover:border-orange-300"}`}>
              {f === "all" ? `All (${bills.length})` : `${f.charAt(0).toUpperCase()+f.slice(1)} (${bills.filter(b=>b.status===f).length})`}
            </button>
          ))}
        </div>

        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          {filteredBills.length === 0 ? (
            <div className="p-10 text-center text-gray-400">
              <Receipt className="h-10 w-10 mx-auto mb-2 text-gray-200"/>
              <p className="text-sm">{billFilter === "all" ? 'No vendor bills — click "Add Bill" to add one' : `No ${billFilter} bills`}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50">
                    {["Vendor","Project","Category","Amount","Paid","Balance","Status","Due Date","Actions"].map(h => (
                      <th key={h} className="px-4 py-3 text-left text-[11px] text-gray-400 font-semibold uppercase tracking-wide whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {filteredBills.map(b => (
                    <tr key={b.id} className={`hover:bg-gray-50 ${b.status === "overdue" ? "bg-red-50/30" : ""}`}>
                      <td className="px-4 py-3 font-semibold text-gray-800 whitespace-nowrap">{b.vendorName}</td>
                      <td className="px-4 py-3 text-gray-500 whitespace-nowrap">{b.projectName}</td>
                      <td className="px-4 py-3 text-gray-400 text-xs">{b.category ?? "—"}</td>
                      <td className="px-4 py-3 font-bold text-gray-900 tabular-nums">{fmtAmt(b.amount)}</td>
                      <td className="px-4 py-3 text-green-700 tabular-nums">{fmtAmt(b.paidAmount)}</td>
                      <td className="px-4 py-3 font-semibold text-red-600 tabular-nums">{fmtAmt(b.outstanding)}</td>
                      <td className="px-4 py-3"><span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${STATUS_COLOR[b.status] ?? "bg-gray-100 text-gray-600"}`}>{b.status}</span></td>
                      <td className={`px-4 py-3 text-xs whitespace-nowrap ${b.status === "overdue" ? "text-red-600 font-semibold" : "text-gray-500"}`}>{fmt(b.dueDate)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          {b.outstanding > 0 && <button onClick={() => openPayDialog("bill", b.id, b.outstanding, b.vendorName)} className="text-[11px] bg-orange-600 text-white rounded-md px-2.5 py-1 hover:bg-orange-700">Record</button>}
                          <button onClick={() => handleDeleteBill(b.id)} className="text-gray-300 hover:text-red-500 p-0.5"><Trash2 className="h-3.5 w-3.5"/></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  function renderCashFlow() {
    const projCash = projects.map(p => {
      const pInv  = invoices.filter(i => i.projectId === p.id);
      const pBill = bills.filter(b => b.projectId === p.id);
      return { name: p.name, client: p.clientName, income: pInv.reduce((s,i)=>s+i.paidAmount,0), expense: pBill.reduce((s,b)=>s+b.paidAmount,0), pending: pInv.reduce((s,i)=>s+i.outstanding,0) };
    }).filter(p => p.income > 0 || p.expense > 0 || p.pending > 0);

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Cash Flow</h1>
          <p className="text-sm text-gray-500 mt-0.5">Money in vs money out</p>
        </div>

        {/* Summary */}
        <div className="grid grid-cols-3 gap-4">
          <div className="bg-green-50 border border-green-100 rounded-xl p-5 text-center">
            <p className="text-xs font-semibold text-green-700 uppercase tracking-wide mb-1">Incoming</p>
            <p className="text-3xl font-black text-green-700 tabular-nums">{fmtAmt(cashIn)}</p>
            <p className="text-[10px] text-green-500 mt-1">Collected from clients</p>
          </div>
          <div className="bg-red-50 border border-red-100 rounded-xl p-5 text-center">
            <p className="text-xs font-semibold text-red-700 uppercase tracking-wide mb-1">Outgoing</p>
            <p className="text-3xl font-black text-red-700 tabular-nums">{fmtAmt(cashOut)}</p>
            <p className="text-[10px] text-red-400 mt-1">Paid to vendors</p>
          </div>
          <div className={`${netCash >= 0 ? "bg-blue-50 border-blue-100" : "bg-amber-50 border-amber-100"} border rounded-xl p-5 text-center`}>
            <p className={`text-xs font-semibold uppercase tracking-wide mb-1 ${netCash >= 0 ? "text-blue-700" : "text-amber-700"}`}>Net</p>
            <p className={`text-3xl font-black tabular-nums ${netCash >= 0 ? "text-blue-700" : "text-amber-700"}`}>{fmtAmt(Math.abs(netCash))}</p>
            <p className={`text-[10px] mt-1 ${netCash >= 0 ? "text-blue-500" : "text-amber-500"}`}>{netCash >= 0 ? "Net profit" : "Net deficit"}</p>
          </div>
        </div>

        {/* Per-project */}
        {projCash.length > 0 && (
          <div>
            <h2 className="text-sm font-semibold text-gray-700 mb-3">By Project</h2>
            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-100">
                    {["Project","Client","Collected","Paid Out","Net","Pending"].map(h=>(
                      <th key={h} className="px-4 py-3 text-left text-[11px] text-gray-400 font-semibold uppercase tracking-wide">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {projCash.map(p => (
                    <tr key={p.name} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-semibold text-gray-900">{p.name}</td>
                      <td className="px-4 py-3 text-gray-500 text-xs">{p.client}</td>
                      <td className="px-4 py-3 text-green-700 font-bold tabular-nums">{fmtAmt(p.income)}</td>
                      <td className="px-4 py-3 text-red-600 font-bold tabular-nums">{fmtAmt(p.expense)}</td>
                      <td className={`px-4 py-3 font-bold tabular-nums ${p.income-p.expense >= 0 ? "text-blue-700" : "text-amber-700"}`}>{fmtAmt(Math.abs(p.income-p.expense))}</td>
                      <td className="px-4 py-3 text-amber-600 font-semibold tabular-nums">{fmtAmt(p.pending)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── Main layout ───────────────────────────────────────────────────────────
  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">

      {/* ── Sidebar ── */}
      <aside className={`
        fixed inset-y-0 left-0 z-40 w-56 bg-[#0F172A] flex flex-col transition-transform duration-200
        lg:relative lg:translate-x-0
        ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}
      `}>
        {/* Logo area */}
        <div className="px-5 py-5 border-b border-white/10">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-white font-bold text-sm">UHD Design</p>
              <p className="text-white/40 text-[10px]">Finance Portal</p>
            </div>
            <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-white/40 hover:text-white">
              <X className="h-4 w-4"/>
            </button>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
          {NAV.map(n => (
            <button key={n.id} onClick={() => { setSection(n.id); setSidebarOpen(false); }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${section === n.id ? "bg-white/15 text-white" : "text-white/50 hover:text-white hover:bg-white/8"}`}>
              {n.icon} {n.label}
              {n.id === "invoices" && overdueInvoices.length > 0 && <span className="ml-auto bg-red-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full">{overdueInvoices.length}</span>}
            </button>
          ))}
        </nav>

        {/* User */}
        <div className="px-4 py-4 border-t border-white/10">
          <div className="flex items-center gap-2.5 mb-3">
            <div className="h-8 w-8 rounded-full bg-gradient-to-br from-blue-400 to-cyan-500 flex items-center justify-center text-white font-bold text-xs">
              {accountant.name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-white text-xs font-semibold truncate">{accountant.name}</p>
              <p className="text-white/40 text-[10px] truncate">{accountant.email}</p>
            </div>
          </div>
          <button onClick={handleLogout} className="w-full flex items-center gap-2 text-white/40 hover:text-white text-xs py-1.5 transition-colors">
            <LogOut className="h-3.5 w-3.5"/> Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile overlay */}
      {sidebarOpen && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setSidebarOpen(false)}/>}

      {/* ── Main content ── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top bar */}
        <header className="bg-white border-b border-gray-200 px-4 sm:px-6 py-3 flex items-center gap-3 shrink-0">
          <button onClick={() => setSidebarOpen(true)} className="lg:hidden text-gray-400 hover:text-gray-600">
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16"/></svg>
          </button>
          <div className="flex items-center gap-2 text-sm text-gray-400">
            <span>Finance Portal</span>
            <ChevronRight className="h-3.5 w-3.5"/>
            <span className="text-gray-800 font-medium capitalize">{NAV.find(n=>n.id===section)?.label}</span>
          </div>
          {/* Quick action in header */}
          <div className="ml-auto flex items-center gap-2">
            {lastRefreshed && (
              <span className="hidden sm:block text-[10px] text-gray-400">
                Updated {lastRefreshed.getHours().toString().padStart(2,"0")}:{lastRefreshed.getMinutes().toString().padStart(2,"0")}
              </span>
            )}
            <button onClick={handleRefresh} disabled={refreshing} title="Refresh data" className="h-8 w-8 flex items-center justify-center rounded-lg border border-gray-200 text-gray-400 hover:text-gray-700 hover:border-gray-300 transition-colors disabled:opacity-50">
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}/>
            </button>
            {section === "invoices" && <Button onClick={() => openInvDialog()} disabled={projects.length===0} size="sm" className="bg-blue-600 hover:bg-blue-700 text-white gap-1 h-8 text-xs"><Plus className="h-3.5 w-3.5"/>Invoice</Button>}
            {section === "bills"    && <Button onClick={() => openBillDialog()} disabled={projects.length===0} size="sm" className="bg-orange-600 hover:bg-orange-700 text-white gap-1 h-8 text-xs"><Plus className="h-3.5 w-3.5"/>Bill</Button>}
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
          {section === "dashboard" && renderDashboard()}
          {section === "projects"  && renderProjects()}
          {section === "invoices"  && renderInvoices()}
          {section === "bills"     && renderBills()}
          {section === "cashflow"  && renderCashFlow()}
        </main>
      </div>

      {/* ══ Create Invoice Dialog ══ */}
      <Dialog open={invOpen} onOpenChange={o => { if (!o) setInvOpen(false); }}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto p-0">
          <div className="sticky top-0 z-10 bg-white border-b px-6 py-4 flex items-center gap-2">
            <FileText className="h-5 w-5 text-blue-600"/>
            <h3 className="text-lg font-semibold text-gray-900">Create Invoice</h3>
          </div>
          <div className="px-6 py-5 space-y-6">
            {invError && <div className="text-sm text-red-600 bg-red-50 border border-red-200 p-3 rounded-lg">{invError}</div>}

            {/* Type toggle */}
            <div className="flex rounded-lg border overflow-hidden w-fit">
              {(["project","standalone"] as const).map(t => (
                <button key={t}
                  className={`px-4 py-2 text-sm font-medium transition-colors${t!=="project"?" border-l":""} ${invInvoiceType===t?"bg-blue-600 text-white":"bg-white text-gray-600 hover:bg-gray-50"}`}
                  onClick={() => { setInvInvoiceType(t); if(t==="standalone") setInvProjectId(""); }}>
                  {t==="project"?"Project Invoice":"Standalone Invoice"}
                </button>
              ))}
            </div>

            {/* Client & Project */}
            <section>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">{invInvoiceType==="project"?"Client & Project":"Client Details"}</p>
              <div className="grid grid-cols-2 gap-3">
                {invInvoiceType==="project" && (
                  <div className="col-span-2">
                    <select value={invProjectId} onChange={e => { setInvProjectId(e.target.value); const p=projects.find(p=>p.id===e.target.value); if(p) setInvClient(p.clientName); }}
                      className="w-full border border-gray-200 rounded-md px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500">
                      <option value="">Select Project *</option>
                      {projects.map(p => <option key={p.id} value={p.id}>{p.name} — {p.clientName}</option>)}
                    </select>
                  </div>
                )}
                <Input placeholder="Client Name *" value={invClient} onChange={e => setInvClient(e.target.value)} />
                <Input placeholder="Client GSTIN (optional)" value={invGstin} onChange={e => setInvGstin(e.target.value)} />
                <div className="col-span-2">
                  <Textarea placeholder="Client Address (optional)" rows={2} value={invAddress} onChange={e => setInvAddress(e.target.value)} className="text-sm resize-none" />
                </div>
              </div>
            </section>

            {/* Invoice Info */}
            <section>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Invoice Info</p>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs text-gray-500 mb-1 block">Invoice #</label>
                  <Input value={invNumber} onChange={e => setInvNumber(e.target.value)} />
                </div>
                <div>
                  <label className="text-xs text-gray-500 mb-1 block">Invoice Date</label>
                  <Input type="date" value={invInvoiceDate} onChange={e => setInvInvoiceDate(e.target.value)} />
                </div>
                <div>
                  <label className="text-xs text-gray-500 mb-1 block">Due Date *</label>
                  <Input type="date" value={invDue} onChange={e => setInvDue(e.target.value)} />
                </div>
              </div>
            </section>

            {/* Line Items */}
            <section>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Line Items</p>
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
                    {invLineItems.map((li, idx) => (
                      <tr key={idx} className="border-t">
                        <td className="px-3 py-1.5 text-gray-400 text-xs">{idx+1}</td>
                        <td className="px-2 py-1"><Input placeholder="e.g. Modular Kitchen Design" value={li.description} onChange={e => setInvLineItems(prev => prev.map((x,i) => i===idx?{...x,description:e.target.value}:x))} className="h-8 text-xs border-0 shadow-none focus-visible:ring-0 px-1"/></td>
                        <td className="px-2 py-1"><Input type="number" min="0" value={li.qty||""} onChange={e => setInvLineItems(prev => prev.map((x,i) => i===idx?{...x,qty:Number(e.target.value)||0}:x))} className="h-8 text-xs border-0 shadow-none focus-visible:ring-0 px-1 w-14"/></td>
                        <td className="px-2 py-1">
                          <select value={li.unit} onChange={e => setInvLineItems(prev => prev.map((x,i) => i===idx?{...x,unit:e.target.value}:x))}
                            className="w-full border-0 text-xs outline-none bg-transparent py-1">
                            {["nos","sqft","sqm","rft","lump sum","hours","days","set"].map(u => <option key={u}>{u}</option>)}
                          </select>
                        </td>
                        <td className="px-2 py-1"><Input type="number" min="0" placeholder="0" value={li.rate||""} onChange={e => setInvLineItems(prev => prev.map((x,i) => i===idx?{...x,rate:Number(e.target.value)||0}:x))} className="h-8 text-xs border-0 shadow-none focus-visible:ring-0 px-1"/></td>
                        <td className="px-3 py-1.5 text-right text-sm font-medium text-gray-700">₹{(li.qty*li.rate).toLocaleString("en-IN")}</td>
                        <td className="px-1 py-1">
                          {invLineItems.length > 1 && (
                            <button onClick={() => setInvLineItems(prev => prev.filter((_,i) => i!==idx))} className="text-gray-300 hover:text-red-400 p-1"><Trash2 className="h-3.5 w-3.5"/></button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="px-3 py-2 border-t bg-gray-50/50">
                  <button onClick={() => setInvLineItems(prev => [...prev,{description:"",qty:1,unit:"nos",rate:0}])} className="text-xs text-blue-600 font-medium flex items-center gap-1 hover:text-blue-700">
                    <Plus className="h-3 w-3"/> Add Item
                  </button>
                </div>
              </div>
            </section>

            {/* Taxes & Totals */}
            <section>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Taxes & Totals</p>
              <div className="flex gap-6">
                <div className="flex-1 space-y-3">
                  <div className="flex items-center gap-3">
                    <label className="text-sm text-gray-600 w-24">Tax Type</label>
                    <div className="flex rounded-lg border overflow-hidden">
                      {(["cgst_sgst","igst"] as const).map(t => (
                        <button key={t} className={`px-3 py-1.5 text-xs font-medium transition-colors${t==="igst"?" border-l":""} ${invTaxType===t?"bg-blue-600 text-white":"bg-white text-gray-600 hover:bg-gray-50"}`} onClick={() => setInvTaxType(t)}>
                          {t==="cgst_sgst"?"CGST + SGST":"IGST"}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="text-sm text-gray-600 w-24">Tax %</label>
                    <Input type="number" min="0" max="100" value={invTaxPercent} onChange={e => setInvTaxPercent(Number(e.target.value)||0)} className="w-20 h-8 text-sm"/>
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="text-sm text-gray-600 w-24">Discount (₹)</label>
                    <Input type="number" min="0" placeholder="0" value={invDiscount||""} onChange={e => setInvDiscount(Number(e.target.value)||0)} className="w-28 h-8 text-sm"/>
                  </div>
                </div>
                <div className="w-56 bg-gray-50 rounded-lg p-4 space-y-2 text-sm">
                  <div className="flex justify-between text-gray-600"><span>Subtotal</span><span>₹{invSubtotal.toLocaleString("en-IN")}</span></div>
                  {invTaxType==="cgst_sgst" ? (
                    <>
                      <div className="flex justify-between text-gray-600"><span>CGST ({invTaxPercent/2}%)</span><span>₹{(invTaxAmt/2).toLocaleString("en-IN")}</span></div>
                      <div className="flex justify-between text-gray-600"><span>SGST ({invTaxPercent/2}%)</span><span>₹{(invTaxAmt/2).toLocaleString("en-IN")}</span></div>
                    </>
                  ) : (
                    <div className="flex justify-between text-gray-600"><span>IGST ({invTaxPercent}%)</span><span>₹{invTaxAmt.toLocaleString("en-IN")}</span></div>
                  )}
                  {invDiscount > 0 && <div className="flex justify-between text-red-500"><span>Discount</span><span>– ₹{invDiscount.toLocaleString("en-IN")}</span></div>}
                  <div className="border-t pt-2 flex justify-between font-bold text-gray-900"><span>Grand Total</span><span>₹{invGrandTotal.toLocaleString("en-IN")}</span></div>
                </div>
              </div>
            </section>

            {/* Notes */}
            <section>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Notes (optional)</p>
              <Textarea placeholder="Payment terms, notes, etc." rows={2} value={invNotes} onChange={e => setInvNotes(e.target.value)} className="text-sm resize-none"/>
            </section>

            {/* Bank Details */}
            <section>
              <button className="flex items-center gap-2 text-xs font-bold text-gray-400 uppercase tracking-wider hover:text-gray-600 w-full text-left"
                onClick={() => setInvShowBank(!invShowBank)}>
                {invShowBank ? <ChevronUp className="h-3.5 w-3.5"/> : <ChevronDown className="h-3.5 w-3.5"/>}
                Bank Details
                <span className="text-gray-300 font-normal normal-case tracking-normal ml-1">(optional — for client reference)</span>
              </button>
              {invShowBank && (
                <div className="grid grid-cols-2 gap-3 mt-3">
                  <Input placeholder="Bank Name" value={invBankName} onChange={e => setInvBankName(e.target.value)}/>
                  <Input placeholder="Account No." value={invAccountNo} onChange={e => setInvAccountNo(e.target.value)}/>
                  <Input placeholder="IFSC Code" value={invIfsc} onChange={e => setInvIfsc(e.target.value)}/>
                  <Input placeholder="Branch" value={invBranch} onChange={e => setInvBranch(e.target.value)}/>
                  <Input placeholder="UPI ID (optional)" value={invUpi} onChange={e => setInvUpi(e.target.value)} className="col-span-2"/>
                </div>
              )}
            </section>
          </div>

          {/* Footer */}
          <div className="sticky bottom-0 bg-white border-t px-6 py-4 flex justify-between items-center">
            <div className="text-sm text-gray-500">Grand Total: <span className="font-bold text-gray-900 text-base">₹{invGrandTotal.toLocaleString("en-IN")}</span></div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setInvOpen(false)} disabled={savingInv}>Cancel</Button>
              <Button onClick={handleCreateInvoice} disabled={savingInv} className="bg-blue-600 hover:bg-blue-700 text-white">
                {savingInv ? <Loader2 className="h-4 w-4 animate-spin"/> : "Create Invoice"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ══ Create Bill Dialog ══ */}
      <Dialog open={billOpen} onOpenChange={o => { if (!o) setBillOpen(false); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><Receipt className="h-5 w-5 text-orange-600"/>Add Vendor Bill</DialogTitle></DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label>Project *</Label>
              <select value={billProjectId} onChange={e => setBillProjectId(e.target.value)}
                className="w-full border border-gray-200 rounded-md px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-orange-500">
                {projects.map(p => <option key={p.id} value={p.id}>{p.name} — {p.clientName}</option>)}
              </select>
            </div>
            <div className="space-y-1.5"><Label>Vendor Name *</Label><Input value={billVendor} onChange={e => setBillVendor(e.target.value)} placeholder="e.g. Sharma Electricals"/></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>Amount (₹) *</Label><Input type="number" min="1" value={billAmount} onChange={e => setBillAmount(e.target.value)} placeholder="15000"/></div>
              <div className="space-y-1.5">
                <Label>Category</Label>
                <select value={billCategory} onChange={e => setBillCategory(e.target.value)} className="w-full border border-gray-200 rounded-md px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-orange-500">
                  {["Materials","Labor","Electrical","Plumbing","Furniture","Transport","Other"].map(c=><option key={c}>{c}</option>)}
                </select>
              </div>
            </div>
            <div className="space-y-1.5"><Label>Due Date *</Label><Input type="date" value={billDue} onChange={e => setBillDue(e.target.value)}/></div>
            <div className="space-y-1.5"><Label>Description</Label><Textarea value={billDesc} onChange={e => setBillDesc(e.target.value)} placeholder="Bill details…" rows={2} className="resize-none text-sm"/></div>
            {billError && <p className="text-sm text-red-500">{billError}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBillOpen(false)} disabled={savingBill}>Cancel</Button>
            <Button onClick={handleCreateBill} disabled={savingBill} className="bg-orange-600 hover:bg-orange-700 text-white">
              {savingBill ? <Loader2 className="h-4 w-4 animate-spin"/> : "Add Bill"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ══ Record Payment Dialog ══ */}
      <Dialog open={payOpen} onOpenChange={o => { if (!o) setPayOpen(false); }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Record Payment</DialogTitle></DialogHeader>
          {payTarget && (
            <div className="space-y-3 py-1">
              <p className="text-sm text-gray-600">{payTarget.type === "invoice" ? "Client:" : "Vendor:"} <strong>{payTarget.label}</strong> <span className="text-gray-400 text-xs ml-1">— Outstanding: {fmtAmt(payTarget.max)}</span></p>
              <div className="space-y-1.5"><Label>Amount (₹)</Label><Input type="number" min="1" max={payTarget.max} value={payAmount} onChange={e => setPayAmount(e.target.value)} placeholder={`Max ${fmtAmt(payTarget.max)}`}/></div>
              <div className="space-y-1.5">
                <Label>Payment Method</Label>
                <select value={payMethod} onChange={e => setPayMethod(e.target.value)} className="w-full border border-gray-200 rounded-md px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500">
                  {["bank_transfer","upi","cash","cheque","card"].map(m=><option key={m} value={m}>{m.replace("_"," ").replace(/\b\w/g,c=>c.toUpperCase())}</option>)}
                </select>
              </div>
              <div className="space-y-1.5"><Label>Reference / UTR (optional)</Label><Input value={payRef} onChange={e => setPayRef(e.target.value)} placeholder="Transaction ID"/></div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayOpen(false)} disabled={savingPay}>Cancel</Button>
            <Button onClick={handleRecordPayment} disabled={savingPay || !payAmount || parseFloat(payAmount) <= 0} className="bg-blue-600 hover:bg-blue-700 text-white">
              {savingPay ? <Loader2 className="h-4 w-4 animate-spin"/> : "Record Payment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}

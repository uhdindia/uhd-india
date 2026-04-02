"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase/client";
import { leadsApi } from "@/lib/api/leads";
import { followUpsApi } from "@/lib/api/followUps";
import { getAuthHeaders } from "@/lib/api/_auth";
import {
  Loader2, LogOut, Phone, MessageCircle, Calendar, CheckCircle,
  TrendingUp, Flame, Thermometer, Snowflake, Search, Clock,
  Plus, ChevronDown, MapPin, X, RefreshCw, UserPlus, Upload,
  FileText, AlertCircle,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";

// ─── Types ────────────────────────────────────────────────────────────────────

interface SalesEmployee {
  id: string;
  name: string;
  email: string;
  area?: string;
  tenantId: string;
  roles: string[];
}

interface SalesLead {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  city?: string;
  stage: string;
  temperature: "hot" | "warm" | "cold";
  estimatedValue?: number;
  notes?: string;
  createdAt: string;
  lastContactedAt?: string;
}

interface SalesFollowUp {
  id: string;
  leadId: string;
  type: "call" | "email" | "meeting" | "site_visit" | "whatsapp";
  scheduledAt: string;
  status: "pending" | "completed" | "missed" | "rescheduled";
  notes?: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const STAGES = ["new", "contacted", "qualified", "proposal_sent", "negotiation", "won", "lost"] as const;

const STAGE_LABELS: Record<string, string> = {
  new: "New", contacted: "Contacted", qualified: "Qualified",
  proposal_sent: "Proposal Sent", negotiation: "Negotiation", won: "Won", lost: "Lost",
};

const STAGE_COLORS: Record<string, string> = {
  new: "bg-blue-100 text-blue-700",
  contacted: "bg-cyan-100 text-cyan-700",
  qualified: "bg-purple-100 text-purple-700",
  proposal_sent: "bg-indigo-100 text-indigo-700",
  negotiation: "bg-amber-100 text-amber-700",
  won: "bg-green-100 text-green-700",
  lost: "bg-red-100 text-red-700",
};

const STAGE_BAR_COLORS: Record<string, string> = {
  new: "bg-blue-500", contacted: "bg-cyan-500", qualified: "bg-purple-500",
  proposal_sent: "bg-indigo-500", negotiation: "bg-amber-500", won: "bg-green-500", lost: "bg-red-500",
};

const TEMP_COLORS: Record<string, string> = {
  hot: "bg-red-100 text-red-700",
  warm: "bg-orange-100 text-orange-700",
  cold: "bg-sky-100 text-sky-700",
};

const FOLLOWUP_TYPES = ["call", "email", "meeting", "site_visit", "whatsapp"] as const;

const FOLLOWUP_EMOJI: Record<string, string> = {
  call: "📞", email: "📧", meeting: "🤝", site_visit: "🏠", whatsapp: "💬",
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function mapRow(r: any): SalesLead {
  return {
    id: r.id,
    name: r.name ?? "",
    phone: r.phone,
    email: r.email,
    city: r.city,
    stage: r.stage ?? "new",
    temperature: r.temperature ?? "cold",
    estimatedValue: r.total_amount,
    notes: r.notes,
    createdAt: r.created_at,
    lastContactedAt: r.last_contacted_at,
  };
}

function formatAmount(v?: number): string {
  if (!v) return "—";
  if (v >= 100000) return `₹${(v / 100000).toFixed(1)}L`;
  if (v >= 1000) return `₹${(v / 1000).toFixed(0)}K`;
  return `₹${v}`;
}

function formatDateTime(ts?: string): string {
  if (!ts) return "—";
  const d = new Date(ts);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true });
}

function isOverdue(ts?: string): boolean {
  if (!ts) return false;
  const d = new Date(ts);
  const now = new Date();
  return d < now && !(d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate());
}

function isToday(ts?: string): boolean {
  if (!ts) return false;
  const d = new Date(ts);
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
}

async function addActivityLogEntry(leadId: string, action: string, summary: string) {
  try {
    const headers = await getAuthHeaders();
    await fetch(`/api/leads/${leadId}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        timeline_entry: { action, summary, actorId: null },
      }),
    });
  } catch (e) {
    console.error("Activity log failed:", e);
  }
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function SalesDashboard() {
  const router = useRouter();
  const { toast } = useToast();
  const [employee, setEmployee] = useState<SalesEmployee | null>(null);
  const [brandName, setBrandName] = useState("");
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [leads, setLeads] = useState<SalesLead[]>([]);
  const [followUps, setFollowUps] = useState<SalesFollowUp[]>([]);

  // UI state
  const [searchQuery, setSearchQuery] = useState("");
  const [tempFilter, setTempFilter] = useState<"all" | "hot">("all");

  // Reschedule state
  const [reschedulingId, setReschedulingId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");

  // Add follow-up dialog
  const [addFuLeadId, setAddFuLeadId] = useState<string | null>(null);
  const [addFuType, setAddFuType] = useState<typeof FOLLOWUP_TYPES[number]>("call");
  const [addFuDate, setAddFuDate] = useState("");
  const [addFuNotes, setAddFuNotes] = useState("");
  const [addFuSaving, setAddFuSaving] = useState(false);

  // Quick note
  const [noteLeadId, setNoteLeadId] = useState<string | null>(null);
  const [noteText, setNoteText] = useState("");
  const [noteSaving, setNoteSaving] = useState(false);

  // Stage move loading
  const [stageSaving, setStageSaving] = useState<string | null>(null);

  // Create lead dialog
  const [createLeadOpen, setCreateLeadOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ name: "", phone: "", email: "", city: "", estimatedValue: "" });
  const [createSaving, setCreateSaving] = useState(false);

  // Import CSV dialog
  const [importOpen, setImportOpen] = useState(false);
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvRows, setCsvRows] = useState<Record<string, string>[]>([]);
  const [csvMapping, setCsvMapping] = useState<Record<string, string>>({});
  const [importSaving, setImportSaving] = useState(false);
  const [importResult, setImportResult] = useState<{ imported: number; skipped: number } | null>(null);

  // ─── Auth & Data Load ─────────────────────────────────────────────────────

  useEffect(() => {
    const supabase = getSupabase();
    let cancelled = false;

    async function init() {
      // Verify Supabase session
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { router.push("/login"); return; }

      // Check employee session storage
      const sessionStr = sessionStorage.getItem("employeeSession");
      if (!sessionStr) { router.push("/login"); return; }
      let sessionData: any;
      try { sessionData = JSON.parse(sessionStr); }
      catch { router.push("/login"); return; }

      // Fetch employee record
      const { data: emp } = await supabase
        .from("employees")
        .select("id,name,email,area,tenant_id,roles,is_active")
        .eq("id", sessionData.id)
        .single();

      if (!emp || !emp.is_active) { router.push("/login"); return; }

      const roles: string[] = emp.roles ?? [];
      if (!roles.includes("sales")) {
        router.push("/employee-dashboard");
        return;
      }

      if (!cancelled) {
        setEmployee({
          id: emp.id, name: emp.name ?? "", email: emp.email ?? "",
          area: emp.area, tenantId: emp.tenant_id, roles,
        });
      }

      // Brand name
      const { data: wconfig } = await supabase
        .from("website_config").select("brand").eq("id", "main").single();
      if (!cancelled && wconfig?.brand) {
        setBrandName((wconfig.brand as any).brandName || "");
      }

      // Leads assigned to this employee
      const { data: leadsData } = await supabase
        .from("leads")
        .select("id,name,phone,email,city,stage,temperature,total_amount,notes,created_at,last_contacted_at")
        .eq("assigned_to", emp.id)
        .order("created_at", { ascending: false });

      const mappedLeads: SalesLead[] = (leadsData || []).map(mapRow);

      if (!cancelled) setLeads(mappedLeads);

      // Follow-ups for those leads (pending only)
      const leadIds = mappedLeads.map(l => l.id);
      if (leadIds.length > 0) {
        const { data: fuData } = await supabase
          .from("follow_ups")
          .select("id,lead_id,type,scheduled_at,status,notes")
          .in("lead_id", leadIds)
          .eq("status", "pending")
          .order("scheduled_at", { ascending: true });

        if (!cancelled) {
          setFollowUps((fuData || []).map((r: any) => ({
            id: r.id,
            leadId: r.lead_id,
            type: r.type ?? "call",
            scheduledAt: r.scheduled_at,
            status: r.status ?? "pending",
            notes: r.notes,
          })));
        }
      }

      if (!cancelled) setLoading(false);
    }

    init().catch(console.error);
    return () => { cancelled = true; };
  }, [router]);

  // ─── Refresh ──────────────────────────────────────────────────────────────

  const refreshLeads = async () => {
    if (!employee) return;
    setIsRefreshing(true);
    try {
      const supabase = getSupabase();
      const { data: leadsData } = await supabase
        .from("leads")
        .select("id,name,phone,email,city,stage,temperature,total_amount,notes,created_at,last_contacted_at")
        .eq("assigned_to", employee.id)
        .order("created_at", { ascending: false });
      const mapped = (leadsData || []).map(mapRow);
      setLeads(mapped);
      const leadIds = mapped.map(l => l.id);
      if (leadIds.length > 0) {
        const { data: fuData } = await supabase
          .from("follow_ups")
          .select("id,lead_id,type,scheduled_at,status,notes")
          .in("lead_id", leadIds)
          .eq("status", "pending")
          .order("scheduled_at", { ascending: true });
        setFollowUps((fuData || []).map((r: any) => ({
          id: r.id, leadId: r.lead_id, type: r.type ?? "call",
          scheduledAt: r.scheduled_at, status: r.status ?? "pending", notes: r.notes,
        })));
      } else {
        setFollowUps([]);
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  // ─── Realtime subscription ────────────────────────────────────────────────

  useEffect(() => {
    if (!employee) return;
    const supabase = getSupabase();
    const channel = supabase
      .channel(`sales-leads-${employee.id}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "leads", filter: `assigned_to=eq.${employee.id}` },
        (payload) => {
          const row = payload.new as any;
          setLeads(prev => {
            const exists = prev.find(l => l.id === row.id);
            if (exists) return prev.map(l => l.id === row.id ? mapRow(row) : l);
            setTimeout(() => toast({ title: "New lead assigned", description: row.name ?? "A lead was assigned to you." }), 0);
            return [mapRow(row), ...prev];
          });
        }
      )
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [employee, toast]);

  // ─── Derived Data ─────────────────────────────────────────────────────────

  const todayAndOverdueFollowUps = useMemo(() => {
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);
    return followUps
      .filter(fu => new Date(fu.scheduledAt) <= endOfToday)
      .sort((a, b) => {
        const aOver = isOverdue(a.scheduledAt);
        const bOver = isOverdue(b.scheduledAt);
        if (aOver && !bOver) return -1;
        if (!aOver && bOver) return 1;
        return new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime();
      });
  }, [followUps]);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return leads.filter(l => {
      if (tempFilter === "hot" && l.temperature !== "hot") return false;
      if (q && ![l.name, l.phone, l.email].some(f => f?.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [leads, searchQuery, tempFilter]);

  const stageCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    STAGES.forEach(s => { counts[s] = leads.filter(l => l.stage === s).length; });
    return counts;
  }, [leads]);

  const statsRow = useMemo(() => {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    return {
      total: leads.length,
      hot: leads.filter(l => l.temperature === "hot").length,
      followUpsToday: todayAndOverdueFollowUps.length,
      wonThisMonth: leads.filter(l => l.stage === "won" && new Date(l.createdAt) >= startOfMonth).length,
    };
  }, [leads, todayAndOverdueFollowUps]);

  // ─── Actions ──────────────────────────────────────────────────────────────

  const handleMarkDone = async (fu: SalesFollowUp) => {
    await followUpsApi.complete(fu.id, `Follow-up completed: ${fu.type}`);
    setFollowUps(prev => prev.filter(f => f.id !== fu.id));
    await addActivityLogEntry(fu.leadId, "updated", `Follow-up completed: ${fu.type}`);
  };

  const handleReschedule = async (fu: SalesFollowUp) => {
    if (!rescheduleDate) return;
    const newTs = new Date(rescheduleDate).toISOString();
    await followUpsApi.update(fu.id, { scheduledAt: newTs } as any);
    setFollowUps(prev => prev.map(f => f.id === fu.id ? { ...f, scheduledAt: newTs } : f));
    setReschedulingId(null);
    setRescheduleDate("");
  };

  const handleMoveStage = async (leadId: string, newStage: string) => {
    setStageSaving(leadId);
    try {
      await leadsApi.changeStage(leadId, newStage);
      setLeads(prev => prev.map(l => l.id === leadId ? { ...l, stage: newStage } : l));
    } catch (e) {
      console.error("Stage move failed:", e);
    } finally {
      setStageSaving(null);
    }
  };

  const handleAddFollowUp = async () => {
    if (!addFuLeadId || !addFuDate) return;
    setAddFuSaving(true);
    try {
      const scheduledAt = new Date(addFuDate).toISOString();
      const result = await followUpsApi.create({
        leadId: addFuLeadId,
        type: addFuType,
        scheduledAt,
        status: "pending",
        notes: addFuNotes || undefined,
      });
      if (result.id) {
        const newFu: SalesFollowUp = {
          id: result.id, leadId: addFuLeadId, type: addFuType,
          scheduledAt, status: "pending", notes: addFuNotes || undefined,
        };
        setFollowUps(prev => [...prev, newFu].sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()));
      }
      await addActivityLogEntry(addFuLeadId, "updated", `Follow-up scheduled: ${addFuType}`);
    } finally {
      setAddFuLeadId(null);
      setAddFuDate("");
      setAddFuNotes("");
      setAddFuSaving(false);
    }
  };

  const handleSaveNote = async (leadId: string) => {
    if (!noteText.trim()) return;
    setNoteSaving(true);
    await addActivityLogEntry(leadId, "commented", noteText.trim());
    setNoteLeadId(null);
    setNoteText("");
    setNoteSaving(false);
  };

  const handleLogout = async () => {
    void fetch("/api/auth/logout", { method: "POST" });
    await getSupabase().auth.signOut();
    sessionStorage.removeItem("employeeSession");
    router.push("/login");
  };

  // ─── Create Lead ──────────────────────────────────────────────────────────

  const handleCreateLead = async () => {
    if (!employee || !createForm.name.trim()) return;
    setCreateSaving(true);
    try {
      const result = await leadsApi.create({
        name: createForm.name.trim(),
        phone: createForm.phone.trim() || "",
        email: createForm.email.trim() || "",
        city: createForm.city.trim() || undefined,
        estimatedValue: createForm.estimatedValue ? Number(createForm.estimatedValue) : 0,
        stage: "new",
        source: "manual",
        score: 0,
        assignedTo: employee.id,
        followUpCount: 0,
      } as any);
      if (result.id) {
        toast({ title: "Lead created", description: `${createForm.name} added to your leads.` });
        await refreshLeads();
      }
      setCreateLeadOpen(false);
      setCreateForm({ name: "", phone: "", email: "", city: "", estimatedValue: "" });
    } catch (e: any) {
      toast({ title: "Failed to create lead", description: e.message, variant: "destructive" });
    } finally {
      setCreateSaving(false);
    }
  };

  // ─── CSV Import ───────────────────────────────────────────────────────────

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      const lines = text.trim().split(/\r?\n/).filter(Boolean);
      if (lines.length < 2) return;
      const headers = lines[0].split(",").map(h => h.trim().replace(/^"|"$/g, ""));
      const rows = lines.slice(1).map(line => {
        const vals = line.split(",").map(v => v.trim().replace(/^"|"$/g, ""));
        return headers.reduce((obj, h, i) => ({ ...obj, [h]: vals[i] ?? "" }), {} as Record<string, string>);
      });
      setCsvHeaders(headers);
      setCsvRows(rows);
      // Auto-detect column mapping
      const autoMap: Record<string, string> = {};
      const normalize = (s: string) => s.toLowerCase().replace(/[\s_-]/g, "");
      headers.forEach(h => {
        const n = normalize(h);
        if (!autoMap.name && ["name","fullname","clientname","leadname","customername"].includes(n)) autoMap.name = h;
        else if (!autoMap.phone && ["phone","mobile","contact","contactno","mobileno","phoneno"].includes(n)) autoMap.phone = h;
        else if (!autoMap.email && ["email","emailid","emailaddress"].includes(n)) autoMap.email = h;
        else if (!autoMap.city && ["city","location","area","place"].includes(n)) autoMap.city = h;
        else if (!autoMap.estimatedValue && ["budget","estimatedvalue","amount","value","totalamount","estimate"].includes(n)) autoMap.estimatedValue = h;
      });
      setCsvMapping(autoMap);
      setImportResult(null);
    };
    reader.readAsText(file);
  };

  const handleImportCsv = async () => {
    if (!employee || csvRows.length === 0) return;
    setImportSaving(true);
    let imported = 0;
    let skipped = 0;
    try {
      for (const row of csvRows) {
        const name = csvMapping.name ? row[csvMapping.name]?.trim() : "";
        if (!name) { skipped++; continue; }
        const val = csvMapping.estimatedValue ? Number(row[csvMapping.estimatedValue]?.replace(/[₹,\s]/g, "")) : 0;
        try {
          await leadsApi.create({
            name,
            phone: csvMapping.phone ? (row[csvMapping.phone]?.trim() || "") : "",
            email: csvMapping.email ? (row[csvMapping.email]?.trim() || "") : "",
            city: csvMapping.city ? (row[csvMapping.city]?.trim() || undefined) : undefined,
            estimatedValue: val && !isNaN(val) ? val : 0,
            stage: "new",
            source: "import",
            score: 0,
            assignedTo: employee.id,
            followUpCount: 0,
          } as any);
          imported++;
        } catch { skipped++; }
      }
      setImportResult({ imported, skipped });
      await refreshLeads();
      toast({ title: `Imported ${imported} lead${imported !== 1 ? "s" : ""}`, description: skipped > 0 ? `${skipped} rows skipped (missing name).` : undefined });
    } finally {
      setImportSaving(false);
    }
  };

  const resetImport = () => {
    setCsvHeaders([]);
    setCsvRows([]);
    setCsvMapping({});
    setImportResult(null);
    setImportOpen(false);
  };

  // ─── Render ───────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    );
  }
  if (!employee) return null;

  const maxLeadsForBar = Math.max(...Object.values(stageCounts), 1);

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-full bg-blue-600 flex items-center justify-center text-white font-bold text-sm">
            {employee.name.charAt(0).toUpperCase()}
          </div>
          <div>
            <p className="font-semibold text-gray-900 text-sm">{employee.name}</p>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 tracking-wide">
                SALES
              </span>
              {employee.area && (
                <span className="text-[10px] text-gray-400 flex items-center gap-0.5">
                  <MapPin className="h-2.5 w-2.5" /> {employee.area}
                </span>
              )}
            </div>
          </div>
        </div>
        {brandName && <p className="text-sm font-bold text-gray-700 hidden sm:block">{brandName}</p>}
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={refreshLeads} disabled={isRefreshing} className="text-gray-500 hover:text-gray-700 gap-1.5">
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
          <Button variant="ghost" size="sm" onClick={handleLogout} className="text-gray-500 hover:text-gray-700 gap-1.5">
            <LogOut className="h-4 w-4" /> Sign Out
          </Button>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4 py-5 space-y-6">

        {/* Stats Row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: "My Leads", value: statsRow.total, icon: <TrendingUp className="h-4 w-4 text-blue-500" />, bg: "bg-blue-50" },
            { label: "Hot Leads", value: statsRow.hot, icon: <Flame className="h-4 w-4 text-red-500" />, bg: "bg-red-50" },
            { label: "Follow-ups", value: statsRow.followUpsToday, icon: <Clock className="h-4 w-4 text-amber-500" />, bg: "bg-amber-50" },
            { label: "Won / Month", value: statsRow.wonThisMonth, icon: <CheckCircle className="h-4 w-4 text-green-500" />, bg: "bg-green-50" },
          ].map(stat => (
            <div key={stat.label} className={`${stat.bg} rounded-xl p-4 flex items-center gap-3`}>
              {stat.icon}
              <div>
                <p className="text-xl font-bold text-gray-900">{stat.value}</p>
                <p className="text-xs text-gray-500">{stat.label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Today's Follow-ups */}
        <section>
          <h2 className="text-base font-bold text-gray-900 mb-3 flex items-center gap-2">
            <Calendar className="h-4 w-4 text-amber-500" /> Today's Follow-ups
            {todayAndOverdueFollowUps.length > 0 && (
              <Badge className="bg-amber-100 text-amber-700 border-none text-xs">{todayAndOverdueFollowUps.length}</Badge>
            )}
          </h2>
          {todayAndOverdueFollowUps.length === 0 ? (
            <div className="text-center py-10 bg-white rounded-xl border border-dashed border-gray-200">
              <CheckCircle className="h-8 w-8 text-green-400 mx-auto mb-2" />
              <p className="text-sm text-gray-400">No follow-ups due today</p>
            </div>
          ) : (
            <div className="space-y-2">
              {todayAndOverdueFollowUps.map(fu => {
                const lead = leads.find(l => l.id === fu.leadId);
                const overdue = isOverdue(fu.scheduledAt);
                return (
                  <FollowUpCard
                    key={fu.id}
                    fu={fu}
                    lead={lead}
                    overdue={overdue}
                    isRescheduling={reschedulingId === fu.id}
                    rescheduleDate={rescheduleDate}
                    onMarkDone={() => handleMarkDone(fu)}
                    onStartReschedule={() => { setReschedulingId(fu.id); setRescheduleDate(""); }}
                    onReschedule={() => handleReschedule(fu)}
                    onCancelReschedule={() => { setReschedulingId(null); setRescheduleDate(""); }}
                    onRescheduleDateChange={setRescheduleDate}
                  />
                );
              })}
            </div>
          )}
        </section>

        {/* My Leads */}
        <section>
          <div className="flex items-center justify-between mb-3 gap-2">
            <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-blue-500" /> My Leads
            </h2>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => { setImportOpen(true); setCsvHeaders([]); setCsvRows([]); setCsvMapping({}); setImportResult(null); }}
                className="h-8 text-xs gap-1.5 border-dashed"
              >
                <Upload className="h-3.5 w-3.5" /> Import CSV
              </Button>
              <Button
                size="sm"
                onClick={() => { setCreateForm({ name: "", phone: "", email: "", city: "", estimatedValue: "" }); setCreateLeadOpen(true); }}
                className="h-8 text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white"
              >
                <UserPlus className="h-3.5 w-3.5" /> New Lead
              </Button>
            </div>
          </div>
          {/* Search + Filter */}
          <div className="flex gap-2 mb-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Search name, phone..."
                className="pl-9 h-9"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
              />
            </div>
            <Button
              size="sm"
              variant={tempFilter === "hot" ? "default" : "outline"}
              onClick={() => setTempFilter(v => v === "hot" ? "all" : "hot")}
              className={tempFilter === "hot" ? "bg-red-600 hover:bg-red-700 text-white" : ""}
            >
              <Flame className="h-3.5 w-3.5 mr-1" /> Hot
            </Button>
          </div>

          {filteredLeads.length === 0 ? (
            <div className="text-center py-10 bg-white rounded-xl border border-dashed border-gray-200">
              <TrendingUp className="h-8 w-8 text-gray-300 mx-auto mb-2" />
              <p className="text-sm text-gray-400">{leads.length === 0 ? "No leads assigned yet" : "No leads match your filter"}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredLeads.map(lead => (
                <LeadSalesCard
                  key={lead.id}
                  lead={lead}
                  hasNoFollowUp={followUps.filter(f => f.leadId === lead.id).length === 0}
                  stageSaving={stageSaving === lead.id}
                  noteLeadId={noteLeadId}
                  noteText={noteText}
                  noteSaving={noteSaving}
                  onMoveStage={(stage) => handleMoveStage(lead.id, stage)}
                  onAddFollowUp={() => {
                    setAddFuLeadId(lead.id);
                    setAddFuType("call");
                    setAddFuDate("");
                    setAddFuNotes("");
                  }}
                  onToggleNote={() => {
                    if (noteLeadId === lead.id) { setNoteLeadId(null); setNoteText(""); }
                    else { setNoteLeadId(lead.id); setNoteText(""); }
                  }}
                  onNoteChange={setNoteText}
                  onSaveNote={() => handleSaveNote(lead.id)}
                />
              ))}
            </div>
          )}
        </section>

        {/* Pipeline Summary */}
        <section>
          <h2 className="text-base font-bold text-gray-900 mb-3">Pipeline Summary</h2>
          <div className="bg-white rounded-xl border border-gray-100 p-4 space-y-3">
            {STAGES.filter(s => s !== "lost").map(stage => {
              const count = stageCounts[stage] ?? 0;
              const pct = maxLeadsForBar > 0 ? Math.round((count / maxLeadsForBar) * 100) : 0;
              return (
                <div key={stage} className="flex items-center gap-3">
                  <div className="w-24 text-xs font-medium text-gray-600 shrink-0">{STAGE_LABELS[stage]}</div>
                  <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${STAGE_BAR_COLORS[stage]}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="w-6 text-xs font-bold text-gray-700 text-right shrink-0">{count}</div>
                </div>
              );
            })}
          </div>
        </section>

      </div>

      {/* Create Lead Dialog */}
      <Dialog open={createLeadOpen} onOpenChange={o => { if (!o) setCreateLeadOpen(false); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><UserPlus className="h-4 w-4 text-blue-600" /> New Lead</DialogTitle></DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1">
              <Label htmlFor="cl-name" className="text-xs">Name *</Label>
              <Input id="cl-name" placeholder="e.g. Ravi Kumar" value={createForm.name} onChange={e => setCreateForm(f => ({ ...f, name: e.target.value }))} className="h-9" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cl-phone" className="text-xs">Phone</Label>
              <Input id="cl-phone" placeholder="e.g. 9876543210" value={createForm.phone} onChange={e => setCreateForm(f => ({ ...f, phone: e.target.value }))} className="h-9" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cl-email" className="text-xs">Email</Label>
              <Input id="cl-email" type="email" placeholder="e.g. ravi@gmail.com" value={createForm.email} onChange={e => setCreateForm(f => ({ ...f, email: e.target.value }))} className="h-9" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="cl-city" className="text-xs">City</Label>
                <Input id="cl-city" placeholder="e.g. Pune" value={createForm.city} onChange={e => setCreateForm(f => ({ ...f, city: e.target.value }))} className="h-9" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cl-val" className="text-xs">Budget (₹)</Label>
                <Input id="cl-val" type="number" placeholder="e.g. 500000" value={createForm.estimatedValue} onChange={e => setCreateForm(f => ({ ...f, estimatedValue: e.target.value }))} className="h-9" />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateLeadOpen(false)}>Cancel</Button>
            <Button onClick={handleCreateLead} disabled={!createForm.name.trim() || createSaving} className="bg-blue-600 hover:bg-blue-700 text-white">
              {createSaving ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : null}
              Add Lead
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Import CSV Dialog */}
      <Dialog open={importOpen} onOpenChange={o => { if (!o) resetImport(); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Upload className="h-4 w-4 text-blue-600" /> Import Leads from CSV</DialogTitle>
          </DialogHeader>

          {csvRows.length === 0 ? (
            <div className="space-y-4 py-2">
              {/* Upload area */}
              <label className="flex flex-col items-center justify-center gap-3 border-2 border-dashed border-gray-200 rounded-xl py-10 cursor-pointer hover:border-blue-400 hover:bg-blue-50/40 transition-colors">
                <FileText className="h-10 w-10 text-gray-300" />
                <div className="text-center">
                  <p className="text-sm font-medium text-gray-700">Click to upload CSV file</p>
                  <p className="text-xs text-gray-400 mt-1">Supports .csv with headers in the first row</p>
                </div>
                <input type="file" accept=".csv,text/csv" className="sr-only" onChange={handleCsvFile} />
              </label>
              {/* Format hint */}
              <div className="bg-gray-50 rounded-lg px-4 py-3 text-xs text-gray-500 space-y-1">
                <p className="font-medium text-gray-700">Expected columns (any order):</p>
                <p>name, phone, email, city, budget</p>
                <p className="text-[11px] mt-1">Column names are auto-detected. You can remap them manually.</p>
              </div>
            </div>
          ) : importResult ? (
            <div className="py-6 flex flex-col items-center gap-3 text-center">
              <div className="h-14 w-14 rounded-full bg-green-100 flex items-center justify-center">
                <CheckCircle className="h-7 w-7 text-green-600" />
              </div>
              <div>
                <p className="font-semibold text-gray-900">Import Complete</p>
                <p className="text-sm text-gray-500 mt-1">
                  <span className="text-green-600 font-medium">{importResult.imported} leads</span> imported
                  {importResult.skipped > 0 && <>, <span className="text-amber-600 font-medium">{importResult.skipped} rows</span> skipped (missing name)</>}
                </p>
              </div>
              <Button onClick={resetImport} className="mt-2 bg-blue-600 hover:bg-blue-700 text-white">Done</Button>
            </div>
          ) : (
            <div className="space-y-4 py-1">
              {/* Row count */}
              <div className="flex items-center gap-2 text-sm text-gray-600 bg-blue-50 rounded-lg px-3 py-2">
                <FileText className="h-4 w-4 text-blue-500 shrink-0" />
                <span><span className="font-semibold">{csvRows.length}</span> rows detected · Map columns below</span>
              </div>

              {/* Column mapping */}
              <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                {(["name", "phone", "email", "city", "estimatedValue"] as const).map(field => (
                  <div key={field} className="space-y-1">
                    <Label className="text-xs capitalize">{field === "estimatedValue" ? "Budget" : field}{field === "name" ? " *" : ""}</Label>
                    <select
                      className="w-full h-8 text-xs border border-gray-200 rounded-md px-2 bg-white focus:outline-none focus:ring-1 focus:ring-blue-400"
                      value={csvMapping[field] ?? ""}
                      onChange={e => setCsvMapping(m => ({ ...m, [field]: e.target.value }))}
                    >
                      <option value="">— skip —</option>
                      {csvHeaders.map(h => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </div>
                ))}
              </div>

              {/* Preview */}
              <div>
                <p className="text-[11px] text-gray-400 mb-1">Preview (first 3 rows)</p>
                <div className="overflow-x-auto rounded-lg border border-gray-100">
                  <table className="text-xs w-full">
                    <thead className="bg-gray-50">
                      <tr>
                        {["name","phone","email","city","estimatedValue"].map(f => (
                          <th key={f} className="px-2 py-1.5 text-left text-gray-500 font-medium">
                            {f === "estimatedValue" ? "Budget" : f}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {csvRows.slice(0, 3).map((row, i) => (
                        <tr key={i} className="border-t border-gray-100">
                          {["name","phone","email","city","estimatedValue"].map(f => (
                            <td key={f} className="px-2 py-1.5 text-gray-700 truncate max-w-[90px]">
                              {csvMapping[f] ? (row[csvMapping[f]] || "—") : <span className="text-gray-300">—</span>}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {!csvMapping.name && (
                <div className="flex items-center gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" /> Map the <strong>Name</strong> column to proceed.
                </div>
              )}
            </div>
          )}

          {csvRows.length > 0 && !importResult && (
            <DialogFooter>
              <Button variant="outline" onClick={resetImport}>Cancel</Button>
              <Button
                onClick={handleImportCsv}
                disabled={!csvMapping.name || importSaving}
                className="bg-blue-600 hover:bg-blue-700 text-white"
              >
                {importSaving ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Upload className="h-4 w-4 mr-1" />}
                Import {csvRows.length} Leads
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>

      {/* Add Follow-up Dialog */}
      <Dialog open={!!addFuLeadId} onOpenChange={open => { if (!open) setAddFuLeadId(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Schedule Follow-up</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <Select value={addFuType} onValueChange={v => setAddFuType(v as typeof FOLLOWUP_TYPES[number])}>
              <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                {FOLLOWUP_TYPES.map(t => (
                  <SelectItem key={t} value={t}>{FOLLOWUP_EMOJI[t]} {t.replace(/_/g, " ")}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              type="datetime-local"
              value={addFuDate}
              onChange={e => setAddFuDate(e.target.value)}
              className="h-9"
            />
            <Input
              placeholder="Notes (optional)"
              value={addFuNotes}
              onChange={e => setAddFuNotes(e.target.value)}
              className="h-9"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddFuLeadId(null)}>Cancel</Button>
            <Button
              onClick={handleAddFollowUp}
              disabled={!addFuDate || addFuSaving}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {addFuSaving ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : null}
              Schedule
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

interface FollowUpCardProps {
  fu: SalesFollowUp;
  lead?: SalesLead;
  overdue: boolean;
  isRescheduling: boolean;
  rescheduleDate: string;
  onMarkDone: () => void;
  onStartReschedule: () => void;
  onReschedule: () => void;
  onCancelReschedule: () => void;
  onRescheduleDateChange: (d: string) => void;
}

function FollowUpCard({
  fu, lead, overdue, isRescheduling, rescheduleDate,
  onMarkDone, onStartReschedule, onReschedule, onCancelReschedule, onRescheduleDateChange,
}: FollowUpCardProps) {
  return (
    <Card className={`border-l-4 ${overdue ? "border-l-red-500" : "border-l-amber-400"} shadow-sm`}>
      <CardContent className="p-4">
        <div className="flex items-start gap-2 mb-2">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              {overdue ? (
                <Badge className="bg-red-100 text-red-700 border-none text-[10px]">OVERDUE</Badge>
              ) : (
                <Badge className="bg-amber-100 text-amber-700 border-none text-[10px]">TODAY</Badge>
              )}
              <span className="text-xs font-medium text-gray-600">
                {FOLLOWUP_EMOJI[fu.type]} {fu.type.replace(/_/g, " ")}
              </span>
            </div>
            <p className="font-semibold text-gray-900 text-sm">{lead?.name ?? "Unknown Lead"}</p>
            {lead?.phone && (
              <p className="text-xs text-gray-500 mt-0.5 flex items-center gap-1">
                <Phone className="h-3 w-3" /> {lead.phone}
              </p>
            )}
            <p className="text-xs text-gray-400 mt-1">{formatDateTime(fu.scheduledAt)}</p>
            {fu.notes && <p className="text-xs text-gray-500 italic mt-1">{fu.notes}</p>}
          </div>
        </div>

        {isRescheduling ? (
          <div className="flex items-center gap-2 mt-2">
            <Input
              type="datetime-local"
              value={rescheduleDate}
              onChange={e => onRescheduleDateChange(e.target.value)}
              className="h-8 text-xs flex-1"
            />
            <Button size="sm" onClick={onReschedule} disabled={!rescheduleDate} className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white shrink-0">
              Save
            </Button>
            <Button size="sm" variant="ghost" onClick={onCancelReschedule} className="h-8 text-xs shrink-0">
              <X className="h-3 w-3" />
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-2 flex-wrap mt-2">
            <Button size="sm" onClick={onMarkDone} className="h-7 text-xs bg-green-600 hover:bg-green-700 text-white gap-1">
              <CheckCircle className="h-3 w-3" /> Done
            </Button>
            <Button size="sm" variant="outline" onClick={onStartReschedule} className="h-7 text-xs gap-1">
              <Calendar className="h-3 w-3" /> Reschedule
            </Button>
            {fu.type === "whatsapp" && lead?.phone && (
              <a
                href={`https://wa.me/91${lead.phone.replace(/\D/g, "")}?text=${encodeURIComponent(`Hi ${lead.name}, following up on your interior design inquiry.`)}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 px-2.5 py-1 bg-green-50 text-green-700 rounded-md text-xs font-medium hover:bg-green-100"
              >
                <MessageCircle className="h-3 w-3" /> WhatsApp
              </a>
            )}
            {fu.type === "call" && lead?.phone && (
              <a
                href={`tel:${lead.phone}`}
                className="flex items-center gap-1 px-2.5 py-1 bg-blue-50 text-blue-700 rounded-md text-xs font-medium hover:bg-blue-100"
              >
                <Phone className="h-3 w-3" /> Call
              </a>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

interface LeadSalesCardProps {
  lead: SalesLead;
  hasNoFollowUp: boolean;
  stageSaving: boolean;
  noteLeadId: string | null;
  noteText: string;
  noteSaving: boolean;
  onMoveStage: (stage: string) => void;
  onAddFollowUp: () => void;
  onToggleNote: () => void;
  onNoteChange: (text: string) => void;
  onSaveNote: () => void;
}

function LeadSalesCard({
  lead, hasNoFollowUp, stageSaving, noteLeadId, noteText, noteSaving,
  onMoveStage, onAddFollowUp, onToggleNote, onNoteChange, onSaveNote,
}: LeadSalesCardProps) {
  const showNote = noteLeadId === lead.id;

  const tempIcon = lead.temperature === "hot"
    ? <Flame className="h-3.5 w-3.5 text-red-500" />
    : lead.temperature === "warm"
    ? <Thermometer className="h-3.5 w-3.5 text-orange-500" />
    : <Snowflake className="h-3.5 w-3.5 text-sky-500" />;

  const borderColor = lead.temperature === "hot" ? "border-l-red-500"
    : lead.temperature === "warm" ? "border-l-orange-400"
    : "border-l-sky-400";

  return (
    <Card className={`border-l-4 ${borderColor} shadow-sm`}>
      <CardContent className="p-4">
        {/* Lead info */}
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className="font-semibold text-gray-900">{lead.name}</span>
              <div className="flex items-center gap-1">
                {tempIcon}
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full capitalize ${TEMP_COLORS[lead.temperature] ?? "bg-gray-100 text-gray-600"}`}>
                  {lead.temperature}
                </span>
              </div>
              {hasNoFollowUp && (
                <Badge variant="outline" className="bg-red-50 text-red-600 border-red-200 text-[10px]">
                  No F/U set
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-3 text-xs text-gray-500 flex-wrap">
              {lead.phone && (
                <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{lead.phone}</span>
              )}
              {lead.email && <span className="truncate max-w-[180px]">{lead.email}</span>}
              {lead.city && (
                <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{lead.city}</span>
              )}
            </div>
            {lead.estimatedValue && (
              <p className="text-sm font-bold text-gray-900 mt-1">{formatAmount(lead.estimatedValue)}</p>
            )}
          </div>
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${STAGE_COLORS[lead.stage] ?? "bg-gray-100 text-gray-600"}`}>
            {STAGE_LABELS[lead.stage] ?? lead.stage}
          </span>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 flex-wrap">
          {lead.phone && (
            <a
              href={`https://wa.me/91${lead.phone.replace(/\D/g, "")}?text=${encodeURIComponent(`Hi ${lead.name}, this is regarding your interior design inquiry.`)}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 px-2.5 py-1 bg-green-50 text-green-700 rounded-md text-xs font-medium hover:bg-green-100"
            >
              <MessageCircle className="h-3 w-3" /> WhatsApp
            </a>
          )}
          <Select value={lead.stage} onValueChange={onMoveStage} disabled={stageSaving}>
            <SelectTrigger className="h-7 w-auto text-xs border-gray-200 bg-white min-w-[90px]">
              <div className="flex items-center gap-1">
                {stageSaving ? <Loader2 className="h-3 w-3 animate-spin" /> : <ChevronDown className="h-3 w-3" />}
                <span>Stage</span>
              </div>
            </SelectTrigger>
            <SelectContent>
              {STAGES.map(s => (
                <SelectItem key={s} value={s}>{STAGE_LABELS[s]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button size="sm" variant="outline" onClick={onAddFollowUp} className="h-7 text-xs gap-1">
            <Plus className="h-3 w-3" /> F/U
          </Button>
          <Button size="sm" variant="outline" onClick={onToggleNote} className="h-7 text-xs gap-1">
            {showNote ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />} Note
          </Button>
        </div>

        {/* Quick note */}
        {showNote && (
          <div className="mt-3 space-y-2">
            <Textarea
              placeholder="Add a note or activity log entry..."
              value={noteText}
              onChange={e => onNoteChange(e.target.value)}
              rows={2}
              className="text-sm resize-none"
            />
            <div className="flex justify-end">
              <Button
                size="sm"
                onClick={onSaveNote}
                disabled={!noteText.trim() || noteSaving}
                className="h-7 text-xs bg-slate-900 hover:bg-slate-800 text-white"
              >
                {noteSaving ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : null}
                Save Note
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

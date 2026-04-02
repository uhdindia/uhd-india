"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase/client";
import { getEmployeeSession, clearEmployeeSession } from "@/lib/employeeSession";
import {
  Loader2, LogOut, Briefcase, CheckCircle, AlertTriangle,
  Clock, TrendingUp, Calendar, Search, ChevronDown,
  UserCheck, UserX, Users, IndianRupee, Activity,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// ─── Types ─────────────────────────────────────────────────────────────────────

interface PMInfo { id: string; name: string; email: string; tenantId: string; }

interface Task {
  id: string;
  title: string;
  status: "pending" | "in_progress" | "completed";
  dueDate?: string;
}

interface Phase {
  id: string;
  name: string;
  tasks: Task[];
}

interface Project {
  id: string;
  name: string;
  clientName: string;
  clientPhone?: string;
  clientEmail?: string;
  clientCity?: string;
  projectType?: string;
  carpetArea?: number;
  status: string;
  startDate?: string;
  endDate?: string;
  phases: Phase[];
  totalBudget?: number;
  healthStatus?: string;
  assignedDesignerId?: string | null;
  assignedDesignerName?: string;
  assignedSupervisorId?: string | null;
  assignedSupervisorName?: string;
  assignedToName?: string;
  overdueTaskCount?: number;
  updatedAt?: string;
  rooms?: Record<string, number>;
  stylePreference?: string;
  specialRequirements?: string;
  description?: string;
}

interface FinanceSummary {
  totalInvoiced: number;
  totalReceived: number;
  outstanding: number;
  totalVendorBills: number;
  totalPaidToVendors: number;
}

interface TeamMember {
  id: string;
  name: string;
  roles: string[];
  lastActivity: string | null;
  projectCount: number;
}

interface Employee {
  id: string;
  name: string;
  roles: string[];
}

// ─── Constants ─────────────────────────────────────────────────────────────────

const STATUS_PILL: Record<string, string> = {
  planning:    "bg-indigo-100 text-indigo-700",
  in_progress: "bg-blue-100 text-blue-700",
  on_hold:     "bg-amber-100 text-amber-700",
  completed:   "bg-green-100 text-green-700",
  cancelled:   "bg-red-100 text-red-700",
};

const HEALTH_PILL: Record<string, string> = {
  on_track: "bg-green-100 text-green-700",
  at_risk:  "bg-amber-100 text-amber-700",
  delayed:  "bg-red-100 text-red-700",
};

// ─── Helpers ───────────────────────────────────────────────────────────────────

function formatDate(d?: string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function formatAmount(n: number) {
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(1)}Cr`;
  if (n >= 100000)   return `₹${(n / 100000).toFixed(1)}L`;
  if (n >= 1000)     return `₹${Math.round(n / 1000)}K`;
  return `₹${n}`;
}

function computeProgress(phases: Phase[]) {
  const all = phases.flatMap(p => p.tasks ?? []);
  if (all.length === 0) return 0;
  return Math.round((all.filter(t => t.status === "completed").length / all.length) * 100);
}

function daysRemaining(endDate?: string | null): string {
  if (!endDate) return "—";
  const diff = Math.ceil((new Date(endDate).getTime() - Date.now()) / 86400000);
  if (diff < 0) return `${Math.abs(diff)}d overdue`;
  if (diff === 0) return "Due today";
  return `${diff}d left`;
}

function timeAgo(ts: string | null): { label: string; ok: boolean } {
  if (!ts) return { label: "No activity", ok: false };
  const days = Math.floor((Date.now() - new Date(ts).getTime()) / 86400000);
  if (days === 0) return { label: "Today", ok: true };
  if (days === 1) return { label: "Yesterday", ok: true };
  if (days <= 3)  return { label: `${days} days ago`, ok: true };
  return { label: `${days} days ago`, ok: false };
}

// ─── Component ─────────────────────────────────────────────────────────────────

export default function ProjectManagerDashboard() {
  const router = useRouter();
  const tokenRef = useRef<string | null>(null);

  const [pm, setPm]                       = useState<PMInfo | null>(null);
  const [loading, setLoading]             = useState(true);
  const [projects, setProjects]           = useState<Project[]>([]);
  const [teamActivity, setTeamActivity]   = useState<TeamMember[]>([]);
  const [allEmployees, setAllEmployees]   = useState<Employee[]>([]);
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [panelTab, setPanelTab]           = useState("overview");
  const [finance, setFinance]             = useState<FinanceSummary | null>(null);
  const [financeLoading, setFinanceLoading] = useState(false);
  const [search, setSearch]               = useState("");
  const [statusFilter, setStatusFilter]   = useState("all");
  const [assigningSaving, setAssigningSaving] = useState(false);

  // Quick-action state inside sheet
  const [qaDesigner, setQaDesigner]     = useState("none");
  const [qaSupervisor, setQaSupervisor] = useState("none");
  const [qaStatus, setQaStatus]         = useState("");
  const [qaHealth, setQaHealth]         = useState("");

  // ── Auth Init ────────────────────────────────────────────────────────────────

  useEffect(() => {
    const supabase = getSupabase();
    let cancelled = false;

    async function loadWithSession(session: any) {
      if (!session) { clearEmployeeSession(); router.push("/login"); return; }
      tokenRef.current = session.access_token;

      let empData = getEmployeeSession();
      let fromCache = !!empData;
      if (!empData) {
        const { data } = await supabase
          .from("employees")
          .select("id,name,email,tenant_id,roles,is_active")
          .or(`auth_uid.eq.${session.user.id},email.eq.${session.user.email}`)
          .single();
        empData = data;
      }

      // Only check is_active when data came fresh from DB (cached session doesn't have it)
      if (!empData || (!fromCache && !empData.is_active)) { clearEmployeeSession(); router.push("/login"); return; }

      const roles: string[] = empData.roles ?? [];
      if (!roles.includes("project_manager") && !roles.includes("manager") &&
          !roles.includes("admin") && !roles.includes("owner")) {
        router.push("/employee-dashboard"); return;
      }

      if (!cancelled) {
        setPm({ id: empData.id, name: empData.name ?? "", email: empData.email ?? "", tenantId: empData.tenant_id });
      }

      const token = session.access_token;
      const headers = { Authorization: `Bearer ${token}` };

      // Load projects + employees + team activity in parallel
      const [projRes, empRes, teamRes] = await Promise.all([
        fetch("/api/employee/my-projects", { headers }),
        fetch("/api/employees", { headers }),
        fetch("/api/employee/team-activity", { headers }),
      ]);

      if (projRes.ok && !cancelled) {
        const { projects: p } = await projRes.json();
        setProjects(p ?? []);
      }
      if (empRes.ok && !cancelled) {
        const { employees: e } = await empRes.json();
        setAllEmployees(e ?? []);
      }
      if (teamRes.ok && !cancelled) {
        const { team } = await teamRes.json();
        setTeamActivity(team ?? []);
      }

      if (!cancelled) setLoading(false);
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!cancelled) loadWithSession(session);
    });
    return () => { cancelled = true; subscription.unsubscribe(); };
  }, [router]);

  // ── Logout ───────────────────────────────────────────────────────────────────

  const handleLogout = async () => {
    clearEmployeeSession();
    void fetch("/api/auth/logout", { method: "POST" });
    await getSupabase().auth.signOut();
    router.push("/login");
  };

  // ── Open Panel ───────────────────────────────────────────────────────────────

  const openPanel = async (project: Project) => {
    setActiveProject(project);
    setPanelTab("overview");
    setFinance(null);
    setQaDesigner(project.assignedDesignerId ?? "none");
    setQaSupervisor(project.assignedSupervisorId ?? "none");
    setQaStatus(project.status);
    setQaHealth(project.healthStatus ?? "on_track");
    setFinanceLoading(true);
    try {
      const token = tokenRef.current;
      const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(`/api/projects/${project.id}/finance`, { headers });
      if (res.ok) setFinance(await res.json());
    } catch { /* ignore */ }
    finally { setFinanceLoading(false); }
  };

  // ── Refresh projects list ─────────────────────────────────────────────────────

  const refreshProjects = async () => {
    const token = tokenRef.current;
    if (!token) return;
    const res = await fetch("/api/employee/my-projects", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const { projects: p } = await res.json();
      setProjects(p ?? []);
    }
  };

  // ── Quick Assign ─────────────────────────────────────────────────────────────

  const quickAssign = async (projectId: string, role: string, userId: string) => {
    if (userId === "none" || !tokenRef.current) return;
    setAssigningSaving(true);
    try {
      await fetch(`/api/projects/${projectId}/assign-role`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenRef.current}`,
        },
        body: JSON.stringify({ role, userId }),
      });
      await refreshProjects();
      // Update activeProject so Overview tab reflects change immediately
      const empName = allEmployees.find(e => e.id === userId)?.name ?? "";
      setActiveProject(prev => {
        if (!prev || prev.id !== projectId) return prev;
        if (role === "designer") return { ...prev, assignedDesignerId: userId, assignedDesignerName: empName };
        if (role === "supervisor") return { ...prev, assignedSupervisorId: userId, assignedSupervisorName: empName };
        return prev;
      });
    } finally {
      setAssigningSaving(false);
    }
  };

  // ── Quick Status Update ───────────────────────────────────────────────────────

  const updateStatus = async (projectId: string, status: string, health: string) => {
    if (!tokenRef.current) return;
    setAssigningSaving(true);
    try {
      await fetch(`/api/projects/${projectId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenRef.current}`,
        },
        body: JSON.stringify({ status, health_status: health }),
      });
      setProjects(prev => prev.map(p =>
        p.id === projectId ? { ...p, status, healthStatus: health } : p
      ));
      setActiveProject(prev => prev && prev.id === projectId
        ? { ...prev, status, healthStatus: health } : prev
      );
    } finally {
      setAssigningSaving(false);
    }
  };

  // ── Loading State ─────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
      </div>
    );
  }
  if (!pm) return null;

  // ── Derived Data ──────────────────────────────────────────────────────────────

  const activeCount  = projects.filter(p => p.status === "in_progress").length;
  const atRiskCount  = projects.filter(p => p.healthStatus === "at_risk").length;
  const delayedCount = projects.filter(p => p.healthStatus === "delayed").length;
  const thisMonth    = new Date();
  const completedThisMonth = projects.filter(p => {
    if (p.status !== "completed") return false;
    if (!p.updatedAt) return false;
    const d = new Date(p.updatedAt);
    return d.getMonth() === thisMonth.getMonth() && d.getFullYear() === thisMonth.getFullYear();
  }).length;

  const atRiskProjects = projects.filter(
    p => p.healthStatus === "at_risk" || p.healthStatus === "delayed"
  );

  const totalOverdue = projects.reduce((s, p) => s + (p.overdueTaskCount ?? 0), 0);

  // Filter + search
  const filtered = projects.filter(p => {
    const matchSearch = !search ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.clientName.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === "all" || p.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const designers   = allEmployees.filter(e => e.roles.includes("designer"));
  const supervisors = allEmployees.filter(e => e.roles.includes("site_supervisor"));
  const teamDesigners   = teamActivity.filter(m => m.roles.includes("designer"));
  const teamSupervisors = teamActivity.filter(m => m.roles.includes("site_supervisor"));

  // ── Render ────────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-gray-50">

      {/* ── Header ── */}
      <header className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-full bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center text-white font-bold text-sm">
            {pm.name.charAt(0).toUpperCase()}
          </div>
          <div>
            <p className="font-semibold text-gray-900 text-sm">{pm.name}</p>
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-violet-100 text-violet-700 tracking-wide">
              PROJECT MANAGER
            </span>
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={handleLogout} className="text-gray-500 hover:text-gray-700 gap-1.5">
          <LogOut className="h-4 w-4" /> Sign Out
        </Button>
      </header>

      <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">

        {/* ── Section 1: KPI Cards ── */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {[
            { label: "Active Projects",      value: activeCount,         icon: <Briefcase className="h-4 w-4 text-violet-500" />,  bg: "bg-violet-50",  border: "border-violet-100" },
            { label: "At Risk",              value: atRiskCount,         icon: <AlertTriangle className="h-4 w-4 text-amber-500" />, bg: "bg-amber-50",  border: "border-amber-100" },
            { label: "Delayed",              value: delayedCount,        icon: <Clock className="h-4 w-4 text-red-500" />,          bg: "bg-red-50",    border: "border-red-100" },
            { label: "Done This Month",      value: completedThisMonth,  icon: <CheckCircle className="h-4 w-4 text-green-500" />,  bg: "bg-green-50",  border: "border-green-100" },
            { label: "Overdue Tasks",        value: totalOverdue,        icon: <Activity className="h-4 w-4 text-rose-500" />,      bg: "bg-rose-50",   border: "border-rose-100" },
          ].map(stat => (
            <div key={stat.label} className={`${stat.bg} border ${stat.border} rounded-xl p-4 flex items-center gap-3`}>
              <div className="shrink-0">{stat.icon}</div>
              <div>
                <p className="text-2xl font-bold text-gray-900">{stat.value}</p>
                <p className="text-xs text-gray-500 leading-tight">{stat.label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* ── Section 2: At Risk / Delayed Alert Block ── */}
        {atRiskProjects.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-3">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <h3 className="text-sm font-bold text-amber-800">
                Projects Needing Attention ({atRiskProjects.length})
              </h3>
            </div>
            <div className="space-y-0">
              {atRiskProjects.map((p, i) => (
                <div
                  key={p.id}
                  className={`flex items-center justify-between py-2.5 ${i < atRiskProjects.length - 1 ? "border-b border-amber-200" : ""}`}
                >
                  <div className="min-w-0">
                    <p className="font-medium text-sm text-gray-900 truncate">{p.name}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-xs text-gray-500">{p.clientName}</span>
                      {p.endDate && (
                        <span className="text-[11px] text-red-600 font-medium">
                          · {daysRemaining(p.endDate)}
                        </span>
                      )}
                      {(p.overdueTaskCount ?? 0) > 0 && (
                        <span className="text-[11px] text-red-700 font-bold">
                          · {p.overdueTaskCount} overdue task{p.overdueTaskCount !== 1 ? "s" : ""}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-3">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full capitalize ${HEALTH_PILL[p.healthStatus ?? ""] ?? "bg-gray-100 text-gray-600"}`}>
                      {(p.healthStatus ?? "").replace("_", " ")}
                    </span>
                    <Button size="sm" variant="outline" className="h-7 text-xs px-2 border-amber-300 hover:bg-amber-100"
                      onClick={() => openPanel(p)}>
                      View
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Section 3: Project Table ── */}
        <div>
          {/* Filter bar */}
          <div className="flex items-center gap-2 mb-3 flex-wrap">
            <h2 className="text-base font-bold text-gray-900 mr-auto">
              All Projects ({filtered.length})
            </h2>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Search project / client…"
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="h-8 pl-8 pr-3 text-xs border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-violet-300 w-48"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-8 text-xs w-36">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="planning">Planning</SelectItem>
                <SelectItem value="in_progress">In Progress</SelectItem>
                <SelectItem value="on_hold">On Hold</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {filtered.length === 0 ? (
            <div className="text-center py-16 bg-white rounded-xl border border-gray-200">
              <Briefcase className="h-10 w-10 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500 text-sm">
                {projects.length === 0 ? "No projects assigned yet" : "No projects match your filters"}
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
              <table className="w-full text-sm min-w-[760px]">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50 text-xs font-semibold text-gray-500">
                    <th className="text-left px-4 py-3">Project</th>
                    <th className="text-left px-4 py-3">Client</th>
                    <th className="text-left px-4 py-3">Status</th>
                    <th className="text-left px-4 py-3 w-32">Progress</th>
                    <th className="text-left px-4 py-3">Health</th>
                    <th className="text-left px-4 py-3 hidden md:table-cell">Designer</th>
                    <th className="text-left px-4 py-3 hidden md:table-cell">Supervisor</th>
                    <th className="text-left px-4 py-3 hidden lg:table-cell">Deadline</th>
                    <th className="text-left px-4 py-3 hidden lg:table-cell">Overdue</th>
                    <th className="px-4 py-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(project => {
                    const progress = computeProgress(project.phases);
                    return (
                      <tr key={project.id}
                        className="border-b border-gray-50 last:border-0 hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-3">
                          <p className="font-medium text-gray-900 text-sm leading-tight">{project.name}</p>
                          {project.projectType && (
                            <p className="text-[11px] text-gray-400 mt-0.5">{project.projectType}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-gray-600 text-sm">{project.clientName || "—"}</td>
                        <td className="px-4 py-3">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full capitalize ${STATUS_PILL[project.status] ?? "bg-gray-100 text-gray-600"}`}>
                            {project.status.replace("_", " ")}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden min-w-[48px]">
                              <div className="h-full bg-violet-500 rounded-full" style={{ width: `${progress}%` }} />
                            </div>
                            <span className="text-[11px] text-gray-500 w-7 text-right">{progress}%</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {project.healthStatus && (
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full capitalize ${HEALTH_PILL[project.healthStatus] ?? "bg-gray-100 text-gray-600"}`}>
                              {project.healthStatus.replace("_", " ")}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 hidden md:table-cell text-xs text-gray-600">
                          {project.assignedDesignerName || <span className="text-gray-300 italic">Unassigned</span>}
                        </td>
                        <td className="px-4 py-3 hidden md:table-cell text-xs text-gray-600">
                          {project.assignedSupervisorName || <span className="text-gray-300 italic">Unassigned</span>}
                        </td>
                        <td className="px-4 py-3 hidden lg:table-cell">
                          {project.endDate ? (
                            <span className={`text-xs ${daysRemaining(project.endDate).includes("overdue") ? "text-red-600 font-semibold" : "text-gray-500"}`}>
                              <Calendar className="h-2.5 w-2.5 inline mr-1 mb-0.5" />
                              {daysRemaining(project.endDate)}
                            </span>
                          ) : <span className="text-gray-300 text-xs">—</span>}
                        </td>
                        <td className="px-4 py-3 hidden lg:table-cell">
                          {(project.overdueTaskCount ?? 0) > 0 ? (
                            <span className="text-xs font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded-full">
                              {project.overdueTaskCount}
                            </span>
                          ) : (
                            <span className="text-gray-300 text-xs">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <Button size="sm" variant="outline"
                            className="h-7 text-xs px-2"
                            onClick={() => openPanel(project)}>
                            View
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* ── Section 4: Team Activity Panel ── */}
        {(teamDesigners.length > 0 || teamSupervisors.length > 0) && (
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Users className="h-4 w-4 text-gray-500" />
              <h2 className="text-base font-bold text-gray-900">Team Activity</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Designers */}
              {teamDesigners.length > 0 && (
                <div className="bg-white border border-gray-200 rounded-xl p-4">
                  <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">Designers</p>
                  <div className="space-y-3">
                    {teamDesigners.map(member => {
                      const { label, ok } = timeAgo(member.lastActivity);
                      return (
                        <div key={member.id} className="flex items-center justify-between">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="h-8 w-8 rounded-full bg-violet-100 flex items-center justify-center text-violet-700 font-bold text-xs shrink-0">
                              {member.name.charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-gray-900 truncate">{member.name}</p>
                              <p className="text-[11px] text-gray-400">{member.projectCount} project{member.projectCount !== 1 ? "s" : ""}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0 ml-2">
                            {ok
                              ? <UserCheck className="h-3.5 w-3.5 text-green-500" />
                              : <UserX className="h-3.5 w-3.5 text-red-400" />
                            }
                            <span className={`text-xs font-medium ${ok ? "text-green-600" : "text-red-500"}`}>
                              {label}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {/* Supervisors */}
              {teamSupervisors.length > 0 && (
                <div className="bg-white border border-gray-200 rounded-xl p-4">
                  <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">Site Supervisors</p>
                  <div className="space-y-3">
                    {teamSupervisors.map(member => {
                      const { label, ok } = timeAgo(member.lastActivity);
                      return (
                        <div key={member.id} className="flex items-center justify-between">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="h-8 w-8 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 font-bold text-xs shrink-0">
                              {member.name.charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-gray-900 truncate">{member.name}</p>
                              <p className="text-[11px] text-gray-400">{member.projectCount} project{member.projectCount !== 1 ? "s" : ""}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0 ml-2">
                            {ok
                              ? <UserCheck className="h-3.5 w-3.5 text-green-500" />
                              : <UserX className="h-3.5 w-3.5 text-red-400" />
                            }
                            <span className={`text-xs font-medium ${ok ? "text-green-600" : "text-red-500"}`}>
                              {label}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

      </div>

      {/* ── Project Detail Sheet ── */}
      <Sheet open={!!activeProject} onOpenChange={open => { if (!open) setActiveProject(null); }}>
        <SheetContent side="right" className="w-[95vw] sm:max-w-2xl flex flex-col p-0 overflow-hidden">
          {activeProject && (
            <>
              {/* Sheet Header */}
              <SheetHeader className="shrink-0 px-6 pt-6 pb-4 border-b border-gray-100">
                <div className="flex items-start gap-3">
                  <SheetTitle className="flex-1 text-base leading-tight">{activeProject.name}</SheetTitle>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full capitalize ${STATUS_PILL[activeProject.status] ?? "bg-gray-100 text-gray-600"}`}>
                      {activeProject.status.replace("_", " ")}
                    </span>
                    {activeProject.healthStatus && (
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full capitalize ${HEALTH_PILL[activeProject.healthStatus] ?? "bg-gray-100 text-gray-600"}`}>
                        {activeProject.healthStatus.replace("_", " ")}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3 text-xs text-gray-500 mt-1 flex-wrap">
                  <span>Client: <strong className="text-gray-700">{activeProject.clientName || "—"}</strong></span>
                  {activeProject.endDate && (
                    <span className={daysRemaining(activeProject.endDate).includes("overdue") ? "text-red-600 font-semibold" : ""}>
                      {daysRemaining(activeProject.endDate)}
                    </span>
                  )}
                  {(activeProject.overdueTaskCount ?? 0) > 0 && (
                    <span className="text-red-600 font-bold">{activeProject.overdueTaskCount} overdue task{activeProject.overdueTaskCount !== 1 ? "s" : ""}</span>
                  )}
                </div>
              </SheetHeader>

              <Tabs value={panelTab} onValueChange={setPanelTab} className="flex-1 flex flex-col min-h-0">
                <TabsList className="mx-6 mt-3 shrink-0 bg-gray-100 grid grid-cols-4">
                  <TabsTrigger value="overview" className="text-xs">Overview</TabsTrigger>
                  <TabsTrigger value="timeline" className="text-xs">Timeline</TabsTrigger>
                  <TabsTrigger value="finance" className="text-xs">Finance</TabsTrigger>
                  <TabsTrigger value="actions" className="text-xs">Quick Actions</TabsTrigger>
                </TabsList>

                {/* ── Overview Tab ── */}
                <TabsContent value="overview" className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
                  {/* Key dates + budget */}
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { label: "Start Date",     value: formatDate(activeProject.startDate) },
                      { label: "Target End",      value: formatDate(activeProject.endDate) },
                      { label: "Budget",          value: activeProject.totalBudget ? formatAmount(activeProject.totalBudget) : "—" },
                      { label: "Days Remaining",  value: daysRemaining(activeProject.endDate) },
                    ].map(item => (
                      <div key={item.label} className="bg-gray-50 rounded-lg p-3">
                        <p className="text-xs text-gray-500 mb-1">{item.label}</p>
                        <p className="text-sm font-semibold text-gray-900">{item.value}</p>
                      </div>
                    ))}
                  </div>

                  {/* Progress */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Overall Progress</p>
                      <span className="text-xs font-bold text-gray-700">{computeProgress(activeProject.phases)}%</span>
                    </div>
                    <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
                      <div className="h-full bg-violet-500 rounded-full transition-all"
                        style={{ width: `${computeProgress(activeProject.phases)}%` }} />
                    </div>
                  </div>

                  {/* Team */}
                  <div>
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Assigned Team</p>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { role: "Designer",   name: activeProject.assignedDesignerName },
                        { role: "Supervisor", name: activeProject.assignedSupervisorName },
                      ].map(item => (
                        <div key={item.role} className="bg-gray-50 rounded-lg p-3">
                          <p className="text-[11px] text-gray-400 mb-1">{item.role}</p>
                          <p className="text-sm font-medium text-gray-800">{item.name || <span className="italic text-gray-400">Unassigned</span>}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Client info */}
                  {(activeProject.clientPhone || activeProject.clientEmail || activeProject.clientCity) && (
                    <div>
                      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Client</p>
                      <div className="bg-gray-50 rounded-lg p-3 space-y-1 text-sm text-gray-700">
                        {activeProject.clientPhone && <p>{activeProject.clientPhone}</p>}
                        {activeProject.clientEmail && <p className="text-xs text-blue-600">{activeProject.clientEmail}</p>}
                        {activeProject.clientCity  && <p className="text-xs text-gray-500">{activeProject.clientCity}</p>}
                      </div>
                    </div>
                  )}

                  {/* Project brief */}
                  {(activeProject.projectType || activeProject.carpetArea || activeProject.stylePreference || activeProject.rooms) && (
                    <div>
                      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Project Brief</p>
                      <div className="grid grid-cols-3 gap-2 mb-2">
                        {activeProject.projectType && (
                          <div className="bg-gray-50 rounded-lg p-2 text-center">
                            <p className="text-[10px] text-gray-400">Type</p>
                            <p className="text-xs font-semibold text-gray-800 mt-0.5">{activeProject.projectType}</p>
                          </div>
                        )}
                        {activeProject.carpetArea && (
                          <div className="bg-gray-50 rounded-lg p-2 text-center">
                            <p className="text-[10px] text-gray-400">Carpet Area</p>
                            <p className="text-xs font-semibold text-gray-800 mt-0.5">{activeProject.carpetArea} sq ft</p>
                          </div>
                        )}
                        {activeProject.stylePreference && (
                          <div className="bg-gray-50 rounded-lg p-2 text-center">
                            <p className="text-[10px] text-gray-400">Style</p>
                            <p className="text-xs font-semibold text-gray-800 mt-0.5">{activeProject.stylePreference}</p>
                          </div>
                        )}
                      </div>
                      {activeProject.rooms && Object.keys(activeProject.rooms).length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {Object.entries(activeProject.rooms).map(([room, count]) =>
                            count > 0 ? (
                              <span key={room} className="text-xs bg-violet-50 text-violet-700 px-2 py-0.5 rounded-full">
                                {room}: {count}
                              </span>
                            ) : null
                          )}
                        </div>
                      )}
                      {activeProject.specialRequirements && (
                        <div className="mt-2 bg-amber-50 border border-amber-100 rounded-lg p-2.5 text-xs text-amber-900">
                          <strong>Special Requirements:</strong> {activeProject.specialRequirements}
                        </div>
                      )}
                    </div>
                  )}
                </TabsContent>

                {/* ── Timeline Tab ── */}
                <TabsContent value="timeline" className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
                  {activeProject.phases.length === 0 ? (
                    <p className="text-sm text-gray-400 text-center py-8">No phases defined yet</p>
                  ) : (
                    <>
                      {/* Horizontal phase bar */}
                      <div className="flex items-center gap-0 overflow-x-auto pb-2">
                        {activeProject.phases.map((phase, idx) => {
                          const tasks = phase.tasks ?? [];
                          const done  = tasks.filter(t => t.status === "completed").length;
                          const pct   = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
                          const isComplete = pct === 100;
                          const isActive   = !isComplete && tasks.some(t => t.status === "in_progress");
                          return (
                            <div key={phase.id} className="flex items-center min-w-0">
                              <div className={`flex flex-col items-center px-3 py-2 rounded-xl min-w-[100px] text-center
                                ${isComplete ? "bg-green-50 border border-green-200" : isActive ? "bg-violet-50 border border-violet-200" : "bg-gray-50 border border-gray-200"}`}>
                                <div className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold mb-1
                                  ${isComplete ? "bg-green-500 text-white" : isActive ? "bg-violet-500 text-white" : "bg-gray-200 text-gray-500"}`}>
                                  {isComplete ? "✓" : idx + 1}
                                </div>
                                <p className="text-[10px] font-semibold text-gray-700 leading-tight">{phase.name}</p>
                                <p className="text-[10px] text-gray-400 mt-0.5">{pct}%</p>
                              </div>
                              {idx < activeProject.phases.length - 1 && (
                                <div className="w-6 h-0.5 bg-gray-200 shrink-0 mx-1" />
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Phase detail cards */}
                      <div className="space-y-3">
                        {activeProject.phases.map(phase => {
                          const tasks = phase.tasks ?? [];
                          const done  = tasks.filter(t => t.status === "completed").length;
                          const pct   = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
                          const overdue = tasks.filter(t =>
                            t.dueDate && t.dueDate < new Date().toISOString() && t.status !== "completed"
                          ).length;
                          return (
                            <div key={phase.id} className="border border-gray-100 rounded-xl p-4">
                              <div className="flex items-center justify-between mb-2">
                                <p className="text-sm font-semibold text-gray-900">{phase.name}</p>
                                <div className="flex items-center gap-2">
                                  {overdue > 0 && (
                                    <span className="text-[10px] bg-red-100 text-red-700 font-bold px-1.5 py-0.5 rounded-full">
                                      {overdue} overdue
                                    </span>
                                  )}
                                  <span className="text-xs text-gray-500">{done}/{tasks.length}</span>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 mb-3">
                                <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                                  <div className="h-full bg-violet-400 rounded-full" style={{ width: `${pct}%` }} />
                                </div>
                                <span className="text-[11px] font-bold text-gray-500 w-8 text-right">{pct}%</span>
                              </div>
                              {tasks.length > 0 && (
                                <div className="space-y-1.5">
                                  {tasks.map(task => {
                                    const isOv = task.dueDate && task.dueDate < new Date().toISOString() && task.status !== "completed";
                                    return (
                                      <div key={task.id} className="flex items-center gap-2 text-xs text-gray-600">
                                        {task.status === "completed"
                                          ? <CheckCircle className="h-3.5 w-3.5 text-green-500 shrink-0" />
                                          : task.status === "in_progress"
                                          ? <div className="h-3.5 w-3.5 rounded-full border-2 border-blue-400 shrink-0" />
                                          : <div className="h-3.5 w-3.5 rounded-full border-2 border-gray-300 shrink-0" />
                                        }
                                        <span className={`flex-1 ${task.status === "completed" ? "line-through text-gray-400" : ""} ${isOv ? "text-red-600 font-medium" : ""}`}>
                                          {task.title}
                                        </span>
                                        {isOv && <AlertTriangle className="h-3 w-3 text-red-500 shrink-0" />}
                                        {task.dueDate && (
                                          <span className="text-gray-400 text-[10px]">
                                            {formatDate(task.dueDate)}
                                          </span>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </TabsContent>

                {/* ── Finance Tab ── */}
                <TabsContent value="finance" className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
                  {financeLoading ? (
                    <div className="flex justify-center py-12">
                      <Loader2 className="h-6 w-6 animate-spin text-violet-500" />
                    </div>
                  ) : finance ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        {[
                          { label: "Contract Value", value: activeProject.totalBudget ? formatAmount(activeProject.totalBudget) : "—", color: "text-gray-900" },
                          { label: "Invoiced",       value: formatAmount(finance.totalInvoiced),  color: "text-blue-700" },
                          { label: "Collected",      value: formatAmount(finance.totalReceived),  color: "text-green-700" },
                          { label: "Outstanding",    value: formatAmount(finance.outstanding),    color: finance.outstanding > 0 ? "text-amber-700" : "text-green-700" },
                        ].map(item => (
                          <div key={item.label} className="bg-gray-50 rounded-lg p-3">
                            <p className="text-xs text-gray-500 mb-1">{item.label}</p>
                            <p className={`text-base font-bold ${item.color}`}>{item.value}</p>
                          </div>
                        ))}
                      </div>
                      <div className="border-t border-gray-100 pt-3">
                        <p className="text-xs font-semibold text-gray-500 mb-2">Vendor Payables</p>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="bg-gray-50 rounded-lg p-3">
                            <p className="text-xs text-gray-500 mb-1">Total Bills</p>
                            <p className="text-base font-bold text-gray-900">{formatAmount(finance.totalVendorBills)}</p>
                          </div>
                          <div className="bg-gray-50 rounded-lg p-3">
                            <p className="text-xs text-gray-500 mb-1">Paid to Vendors</p>
                            <p className="text-base font-bold text-gray-900">{formatAmount(finance.totalPaidToVendors)}</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-gray-400 text-center py-8">No finance data available</p>
                  )}
                </TabsContent>

                {/* ── Quick Actions Tab ── */}
                <TabsContent value="actions" className="flex-1 overflow-y-auto px-6 py-4 space-y-6">
                  {/* Assign Team */}
                  <div>
                    <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-3">Assign Team</p>
                    <div className="space-y-3">
                      <div className="flex items-center gap-3">
                        <span className="text-xs text-gray-500 w-24 shrink-0">Designer</span>
                        <Select value={qaDesigner} onValueChange={setQaDesigner}>
                          <SelectTrigger className="h-8 text-xs flex-1">
                            <SelectValue placeholder="Select designer…" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">— Unassigned —</SelectItem>
                            {designers.map(e => (
                              <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Button size="sm" variant="outline" className="h-8 text-xs shrink-0"
                          disabled={qaDesigner === "none" || assigningSaving}
                          onClick={() => quickAssign(activeProject.id, "designer", qaDesigner)}>
                          {assigningSaving ? <Loader2 className="h-3 w-3 animate-spin" /> : "Assign"}
                        </Button>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-xs text-gray-500 w-24 shrink-0">Supervisor</span>
                        <Select value={qaSupervisor} onValueChange={setQaSupervisor}>
                          <SelectTrigger className="h-8 text-xs flex-1">
                            <SelectValue placeholder="Select supervisor…" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">— Unassigned —</SelectItem>
                            {supervisors.map(e => (
                              <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Button size="sm" variant="outline" className="h-8 text-xs shrink-0"
                          disabled={qaSupervisor === "none" || assigningSaving}
                          onClick={() => quickAssign(activeProject.id, "supervisor", qaSupervisor)}>
                          {assigningSaving ? <Loader2 className="h-3 w-3 animate-spin" /> : "Assign"}
                        </Button>
                      </div>
                    </div>
                  </div>

                  {/* Update Status */}
                  <div>
                    <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-3">Update Status</p>
                    <div className="space-y-3">
                      <div className="flex items-center gap-3">
                        <span className="text-xs text-gray-500 w-24 shrink-0">Status</span>
                        <Select value={qaStatus} onValueChange={setQaStatus}>
                          <SelectTrigger className="h-8 text-xs flex-1">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="planning">Planning</SelectItem>
                            <SelectItem value="in_progress">In Progress</SelectItem>
                            <SelectItem value="on_hold">On Hold</SelectItem>
                            <SelectItem value="completed">Completed</SelectItem>
                            <SelectItem value="cancelled">Cancelled</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-xs text-gray-500 w-24 shrink-0">Health</span>
                        <Select value={qaHealth} onValueChange={setQaHealth}>
                          <SelectTrigger className="h-8 text-xs flex-1">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="on_track">On Track</SelectItem>
                            <SelectItem value="at_risk">At Risk</SelectItem>
                            <SelectItem value="delayed">Delayed</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <Button
                        className="w-full h-9 text-sm bg-violet-600 hover:bg-violet-700 text-white"
                        disabled={assigningSaving}
                        onClick={() => updateStatus(activeProject.id, qaStatus, qaHealth)}>
                        {assigningSaving
                          ? <><Loader2 className="h-3.5 w-3.5 animate-spin mr-2" />Saving…</>
                          : "Save Changes"
                        }
                      </Button>
                    </div>
                  </div>
                </TabsContent>
              </Tabs>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

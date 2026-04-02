"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import {
  Search,
  Eye,
  ChevronDown,
  ChevronRight,
  CheckCircle,
  Clock,
  AlertTriangle,
  Activity,
  X,
  User,
  Briefcase,
  IndianRupee,
  Paperclip,
  MessageSquare,
  Send,
  UserPlus,
  KeyRound,
  Loader2,
  Plus,
  Trash2,
  Edit2,
  Save,
  CalendarDays,
  Users,
  CheckCircle2,
  TrendingUp,
  ChevronUp,
  Building2,
  LayoutGrid,
  LayoutList,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useTenantAuth } from "@/hooks/useTenantAuth";
import { useProjects, Project } from "@/hooks/useProjects";
import { useFinance } from "@/hooks/useFinance";
import { useEmployees } from "@/hooks/useEmployees";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { cn } from "@/lib/utils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ActivityLogEntry } from "@/lib/types/project";
import CreateProjectModal from "@/components/projects/CreateProjectModal";

// ── Color tables (Structured Luxury palette) ────────────────────────────────
const STATUS_PILL: Record<string, string> = {
  planning:    "bg-[#EEF2FF] text-[#4B56D2]",
  in_progress: "bg-[#E8F4FD] text-[#1D6FA4]",
  on_hold:     "bg-[#FFF8E8] text-[#A0700A]",
  completed:   "bg-[#EDFBF3] text-[#1A7A47]",
  cancelled:   "bg-[#FFF0F0] text-[#B83232]",
};

const HEALTH_PILL: Record<string, string> = {
  on_track: "bg-[#EDFBF3] text-[#1A7A47]",
  at_risk:  "bg-[#FFF8E8] text-[#A0700A]",
  delayed:  "bg-[#FFF0F0] text-[#B83232]",
};

const HEALTH_DOT: Record<string, string> = {
  on_track: "bg-[#1A7A47]",
  at_risk:  "bg-[#A0700A]",
  delayed:  "bg-[#B83232]",
};

const STATUS_LABELS: Record<string, string> = {
  planning:    "Planning",
  in_progress: "In Progress",
  on_hold:     "On Hold",
  completed:   "Completed",
  cancelled:   "Cancelled",
};

const HEALTH_LABELS: Record<string, string> = {
  on_track: "On Track",
  at_risk:  "At Risk",
  delayed:  "Delayed",
};

const TASK_STATUS_OPTIONS = ["pending", "in_progress", "completed"] as const;

const PROJECT_TYPE_BADGE: Record<string, string> = {
  "New Construction":       "bg-amber-100 text-amber-800",
  "Renovation":             "bg-blue-100 text-blue-800",
  "Old Building Renovation":"bg-slate-100 text-slate-700",
};

const PROJECT_TYPE_GRADIENT: Record<string, string> = {
  "New Construction":       "from-amber-400 to-orange-500",
  "Renovation":             "from-blue-400 to-indigo-500",
  "Old Building Renovation":"from-slate-400 to-gray-600",
};

function getDeadlineInfo(expectedEndDate?: string): { label: string; colorClass: string } | null {
  if (!expectedEndDate) return null;
  const end = new Date(expectedEndDate);
  const now = new Date();
  const diffDays = Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { label: `${Math.abs(diffDays)}d overdue`, colorClass: "text-[#B83232] font-semibold" };
  if (diffDays <= 7)  return { label: `${diffDays}d left`,           colorClass: "text-[#A0700A] font-semibold" };
  return                     { label: `${diffDays}d left`,           colorClass: "text-[#1A7A47]" };
}

export default function ProjectsPage() {
  const { tenant } = useTenantAuth();
  const tenantId = tenant?.id || null;
  const {
    projects, stats, loading,
    updateProject, updatePhase, updateTask, fetchActivityLog,
    deleteProject,
    addTaskAttachment, addTaskComment, assignRole, createProject,
    reloadProjectDetail,
  } = useProjects(tenantId);
  const { getProjectFinanceSummary } = useFinance(tenantId);
  const { employees } = useEmployees(tenantId);
  const currentUser = useCurrentUser();

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [expandedPhases, setExpandedPhases] = useState<Set<string>>(new Set());
  const [activityLog, setActivityLog] = useState<ActivityLogEntry[]>([]);
  const [activeTab, setActiveTab] = useState<"overview" | "phases" | "activity" | "updates" | "finance">("overview");
  const [viewMode, setViewMode] = useState<"table" | "card">(() => {
    if (typeof window !== "undefined") {
      return (localStorage.getItem("projectsViewMode") as "table" | "card") || "table";
    }
    return "table";
  });

  const { toast } = useToast();

  // Client access modal state
  const [clientAccessOpen, setClientAccessOpen] = useState(false);
  const [clientAccessEmail, setClientAccessEmail] = useState("");
  const [clientAccessSaving, setClientAccessSaving] = useState(false);
  const [clientAccessResult, setClientAccessResult] = useState<{ tempPassword?: string } | null>(null);

  // Comment panel state
  const [openCommentTaskId, setOpenCommentTaskId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState("");
  const [commentIsInternal, setCommentIsInternal] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingFileUpload, setPendingFileUpload] = useState<{ projectId: string; phaseId: string; taskId: string } | null>(null);

  const searchLower = searchQuery.toLowerCase();
  const filteredProjects = projects.filter((p) => {
    const matchesSearch =
      !searchQuery ||
      p.clientName.toLowerCase().includes(searchLower) ||
      p.projectName?.toLowerCase().includes(searchLower);
    const matchesStatus = statusFilter === "all" || p.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  // Create project modal
  const [createModalOpen, setCreateModalOpen] = useState(false);

  // Improvement 1: Edit mode
  const [editMode, setEditMode] = useState(false);
  const [editData, setEditData] = useState<{
    projectName: string; projectType: string;
    clientName: string; clientPhone: string; clientEmail: string; clientCity: string;
    startDate: string; endDate: string; totalAmount: string;
  } | null>(null);

  // Improvement 2: Delete
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletingProject, setDeletingProject] = useState(false);

  // Improvement 8: Team member filter
  const [teamMemberFilter, setTeamMemberFilter] = useState<string>("all");

  // Improvement 7: Attention banner
  const [attentionExpanded, setAttentionExpanded] = useState(false);


  const { roles, employeeId } = currentUser;
  const isProjectOwner = roles.includes("owner") || roles.includes("admin") || roles.includes("project_manager");
  const visibleProjects = useMemo(() => {
    let list = filteredProjects;
    if (!isProjectOwner) {
      list = list.filter(
        (p) =>
          p.assignedTo       === employeeId ||
          p.assignedDesigner === employeeId ||
          p.assignedSupervisor === employeeId
      );
    }
    if (teamMemberFilter !== "all") {
      list = list.filter(
        (p) =>
          p.assignedTo         === teamMemberFilter ||
          p.assignedDesigner   === teamMemberFilter ||
          p.assignedSupervisor === teamMemberFilter
      );
    }
    return list;
  }, [filteredProjects, isProjectOwner, employeeId, teamMemberFilter]);

  const totalValue = useMemo(
    () => projects.reduce((sum, p) => sum + (p.totalAmount || 0), 0),
    [projects]
  );

  // Improvement 9: Completed this month
  const completedThisMonth = useMemo(() => {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    return projects.filter(
      (p) => p.status === "completed" && p.updatedAt && new Date(p.updatedAt) >= startOfMonth
    ).length;
  }, [projects]);

  // Improvement 7: Attention projects (at-risk, delayed, or overdue)
  const attentionProjects = useMemo(() => {
    const now = new Date();
    return visibleProjects.filter(
      (p) =>
        p.status !== "completed" &&
        p.status !== "cancelled" &&
        (p.healthStatus === "delayed" ||
          p.healthStatus === "at_risk" ||
          (p.expectedEndDate && new Date(p.expectedEndDate) < now))
    );
  }, [visibleProjects]);

  const formatDate = (timestamp: any) => {
    if (!timestamp) return "-";
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return date.toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" });
  };

  const formatDateTime = (timestamp: any) => {
    if (!timestamp) return "-";
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return date.toLocaleString("en-IN", {
      month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true,
    });
  };

  const formatAmount = (amount: number | undefined) => {
    if (!amount) return "₹0";
    return amount >= 100000
      ? `₹${(amount / 100000).toFixed(1)}L`
      : `₹${amount.toLocaleString("en-IN")}`;
  };

  const openDetails = async (project: Project) => {
    setSelectedProject(project);
    setIsDetailsOpen(true);
    setActiveTab("overview");
    setExpandedPhases(new Set());
    setOpenCommentTaskId(null);
    // Load full detail with phases/tasks/attachments from API
    const full = await reloadProjectDetail(project.id);
    if (full) setSelectedProject(full);
    const log = await fetchActivityLog(project.id);
    setActivityLog(log);
  };

  const togglePhase = (phaseId: string) => {
    setExpandedPhases((prev) => {
      const next = new Set(prev);
      if (next.has(phaseId)) next.delete(phaseId);
      else next.add(phaseId);
      return next;
    });
  };

  const handleStatusChange = async (projectId: string, newStatus: string) => {
    await updateProject(projectId, { status: newStatus as Project["status"] });
    if (selectedProject?.id === projectId) {
      setSelectedProject({ ...selectedProject, status: newStatus as Project["status"] });
    }
  };

  const handleTaskStatusChange = async (
    projectId: string,
    phaseId: string,
    taskId: string,
    newStatus: string
  ) => {
    await updateTask(projectId, phaseId, taskId, { status: newStatus as any });
    if (selectedProject?.id === projectId) {
      const full = await reloadProjectDetail(projectId);
      if (full) setSelectedProject(full);
    }
  };

  const handleTaskProgressChange = async (
    projectId: string,
    phaseId: string,
    taskId: string,
    progress: number
  ) => {
    await updateTask(projectId, phaseId, taskId, { progress });
    if (selectedProject?.id === projectId) {
      const full = await reloadProjectDetail(projectId);
      if (full) setSelectedProject(full);
    }
  };

  const handleAssignProject = async (projectId: string, empId: string) => {
    const newId = empId === "clear" ? "" : empId;
    await updateProject(projectId, { assignedTo: newId });
    if (selectedProject?.id === projectId) {
      setSelectedProject({ ...selectedProject, assignedTo: newId || undefined });
    }
  };

  const handleAssignRole = async (
    role: "designer" | "supervisor" | "accountant" | "manager",
    empId: string
  ) => {
    if (!selectedProject) return;
    const member = employees.find(e => e.id === empId);
    const memberName = member?.name || "Unknown";
    const memberEmail = member?.email;
    await assignRole(selectedProject.id, role, empId, memberName, memberEmail);
  };

  const handleGiveClientAccess = async () => {
    if (!selectedProject || !tenantId || !clientAccessEmail) return;
    setClientAccessSaving(true);
    try {
      const res = await fetch("/api/auth/create-client-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId,
          projectId: selectedProject.id,
          clientEmail: clientAccessEmail,
          clientName: selectedProject.clientName,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      // Send welcome email
      fetch("/api/send-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "client_access_granted",
          to: clientAccessEmail,
          clientName: selectedProject.clientName,
          projectName: selectedProject.projectName || selectedProject.clientName,
          tenantName: tenant?.name,
          loginUrl: `${window.location.origin}/${tenantId}/login`,
          tempPassword: data.tempPassword ?? undefined,
        }),
      }).catch(() => {});

      setClientAccessResult(data.tempPassword ? { tempPassword: data.tempPassword } : null);
      toast({ title: "Client access granted!" });
    } catch (err: any) {
      toast({ title: err.message || "Failed to grant access", variant: "destructive" });
    } finally {
      setClientAccessSaving(false);
    }
  };

  const handleFileUpload = (projectId: string, phaseId: string, taskId: string) => {
    setPendingFileUpload({ projectId, phaseId, taskId });
    fileInputRef.current?.click();
  };

  const onFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !pendingFileUpload) return;
    const { projectId, phaseId, taskId } = pendingFileUpload;
    const uploadedBy = currentUser.employeeId || currentUser.user?.id || "unknown";
    await addTaskAttachment(projectId, phaseId, taskId, file, uploadedBy);
    setPendingFileUpload(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    // Reload detail panel to show new attachment
    if (selectedProject?.id === projectId) {
      const full = await reloadProjectDetail(projectId);
      if (full) setSelectedProject(full);
    }
  };

  const handleAddComment = async (projectId: string, phaseId: string, taskId: string) => {
    if (!commentText.trim()) return;
    const authorId = currentUser.employeeId || currentUser.user?.id || "unknown";
    const authorName = currentUser.user?.displayName || "Admin";
    await addTaskComment(projectId, phaseId, taskId, commentText.trim(), authorId, authorName, commentIsInternal);
    setCommentText("");
    setCommentIsInternal(false);
    // Reload detail panel to show new comment
    if (selectedProject?.id === projectId) {
      const full = await reloadProjectDetail(projectId);
      if (full) setSelectedProject(full);
    }
  };

  // Improvement 1: Edit project
  const handleEditStart = () => {
    if (!selectedProject) return;
    setEditData({
      projectName: selectedProject.projectName || "",
      projectType: (selectedProject as any).projectType || "",
      clientName:  selectedProject.clientName  || "",
      clientPhone: selectedProject.clientPhone || "",
      clientEmail: selectedProject.clientEmail || "",
      clientCity:  selectedProject.clientCity  || "",
      startDate:   selectedProject.startDate   || "",
      endDate:     selectedProject.expectedEndDate || "",
      totalAmount: selectedProject.totalAmount ? String(selectedProject.totalAmount) : "",
    });
    setEditMode(true);
  };

  const handleEditCancel = () => {
    setEditMode(false);
    setEditData(null);
  };

  const handleEditSave = async () => {
    if (!selectedProject || !editData) return;
    const success = await updateProject(selectedProject.id, {
      projectName:     editData.projectName,
      projectType:     editData.projectType || undefined,
      clientName:      editData.clientName,
      clientPhone:     editData.clientPhone,
      clientEmail:     editData.clientEmail,
      clientCity:      editData.clientCity,
      startDate:       editData.startDate   || undefined,
      expectedEndDate: editData.endDate     || undefined,
      totalAmount:     editData.totalAmount ? Number(editData.totalAmount) : 0,
    });
    if (success) {
      setEditMode(false);
      setEditData(null);
      const full = await reloadProjectDetail(selectedProject.id);
      if (full) setSelectedProject(full);
      toast({ title: "Project updated!" });
    } else {
      toast({ title: "Failed to update project", variant: "destructive" });
    }
  };

  // Improvement 2: Delete project
  const handleDeleteProject = async () => {
    if (!selectedProject) return;
    setDeletingProject(true);
    const success = await deleteProject(selectedProject.id);
    setDeletingProject(false);
    if (success) {
      setDeleteConfirmOpen(false);
      setIsDetailsOpen(false);
      setSelectedProject(null);
      toast({ title: "Project deleted." });
    } else {
      toast({ title: "Failed to delete project", variant: "destructive" });
    }
  };

  // Keep selectedProject in sync with live data
  useEffect(() => {
    if (selectedProject) {
      const updated = projects.find((p) => p.id === selectedProject.id);
      if (updated) setSelectedProject(updated);
    }
  }, [projects]);

  const financeSummary = selectedProject ? getProjectFinanceSummary(selectedProject.id) : null;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#E8A020]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Hidden file input for attachments */}
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={onFileSelected}
      />

      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-[20px] font-bold text-[#0A0A0A]">Projects</h1>
          <p className="text-[13px] text-[#8A8A8A] mt-0.5">
            {stats.inProgress} active · {stats.completed} completed
          </p>
        </div>
        {isProjectOwner && (
          <Button
            onClick={() => setCreateModalOpen(true)}
            className="bg-[#E8A020] hover:bg-[#D09010] text-white font-[600] h-9 px-4 text-[13px]"
          >
            <Plus className="h-4 w-4 mr-1.5" />
            Create Project
          </Button>
        )}
      </div>

      {/* Create Project Modal */}
      <CreateProjectModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        employees={employees}
        onCreate={async (data) => {
          const id = await createProject(data);
          toast({ title: "Project created successfully!" });
          return id;
        }}
      />

      {/* Stats bar — 5 KPI cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-5">
        <div className="bg-white border border-[rgba(0,0,0,0.08)] rounded-[12px] p-4 flex items-start gap-3">
          <div className="h-9 w-9 rounded-[8px] bg-[#EEF2FF] flex items-center justify-center shrink-0">
            <Briefcase className="h-4 w-4 text-[#4B56D2]" />
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-[#8A8A8A] mb-0.5">Planning</p>
            <p className="text-[26px] font-bold tabular-nums text-[#0A0A0A] leading-none">{stats.planning}</p>
          </div>
        </div>
        <div className="bg-white border border-[rgba(0,0,0,0.08)] rounded-[12px] p-4 flex items-start gap-3">
          <div className="h-9 w-9 rounded-[8px] bg-[#E8F4FD] flex items-center justify-center shrink-0">
            <Activity className="h-4 w-4 text-[#1D6FA4]" />
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-[#8A8A8A] mb-0.5">In Progress</p>
            <p className="text-[26px] font-bold tabular-nums text-[#0A0A0A] leading-none">{stats.inProgress}</p>
          </div>
        </div>
        <div className="bg-white border border-[rgba(0,0,0,0.08)] rounded-[12px] p-4 flex items-start gap-3">
          <div className="h-9 w-9 rounded-[8px] bg-[#FFF8E8] flex items-center justify-center shrink-0">
            <AlertTriangle className="h-4 w-4 text-[#A0700A]" />
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-[#8A8A8A] mb-0.5">At Risk / Delayed</p>
            <p className={cn("text-[26px] font-bold tabular-nums leading-none", (stats.atRisk + stats.delayed) > 0 ? "text-[#A0700A]" : "text-[#0A0A0A]")}>
              {stats.atRisk + stats.delayed}
            </p>
          </div>
        </div>
        <div className="bg-white border border-[rgba(0,0,0,0.08)] rounded-[12px] p-4 flex items-start gap-3">
          <div className="h-9 w-9 rounded-[8px] bg-[#EDFBF3] flex items-center justify-center shrink-0">
            <CheckCircle2 className="h-4 w-4 text-[#1A7A47]" />
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-[#8A8A8A] mb-0.5">Done This Month</p>
            <p className="text-[26px] font-bold tabular-nums text-[#1A7A47] leading-none">{completedThisMonth}</p>
          </div>
        </div>
        <div className="bg-white border border-[rgba(0,0,0,0.08)] rounded-[12px] p-4 flex items-start gap-3">
          <div className="h-9 w-9 rounded-[8px] bg-[#FFF8E8] flex items-center justify-center shrink-0">
            <IndianRupee className="h-4 w-4 text-[#E8A020]" />
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-[#8A8A8A] mb-0.5">Total Value</p>
            <p className="text-[26px] font-bold tabular-nums text-[#E8A020] leading-none">{formatAmount(totalValue)}</p>
          </div>
        </div>
      </div>

      {/* Needs Attention Banner */}
      {attentionProjects.length > 0 && (
        <div className="mb-4 bg-amber-50 border border-amber-200 rounded-[12px] overflow-hidden">
          <button
            className="w-full flex items-center justify-between px-4 py-2.5 text-left"
            onClick={() => setAttentionExpanded((v) => !v)}
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
              <span className="text-[13px] font-semibold text-amber-800">
                {attentionProjects.length} project{attentionProjects.length > 1 ? "s" : ""} need attention
              </span>
              <div className="flex gap-1.5">
                {attentionProjects.filter(p => p.healthStatus === "delayed").length > 0 && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-red-100 text-red-700">
                    {attentionProjects.filter(p => p.healthStatus === "delayed").length} delayed
                  </span>
                )}
                {attentionProjects.filter(p => p.healthStatus === "at_risk").length > 0 && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700">
                    {attentionProjects.filter(p => p.healthStatus === "at_risk").length} at risk
                  </span>
                )}
              </div>
            </div>
            {attentionExpanded ? (
              <ChevronUp className="h-4 w-4 text-amber-600" />
            ) : (
              <ChevronDown className="h-4 w-4 text-amber-600" />
            )}
          </button>
          {attentionExpanded && (
            <div className="border-t border-amber-200 px-4 py-3 space-y-2">
              {attentionProjects.map((p) => {
                const deadline = getDeadlineInfo(p.expectedEndDate);
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between cursor-pointer hover:bg-amber-100/60 rounded-[8px] px-2 py-1.5 transition-colors"
                    onClick={() => openDetails(p)}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[13px] font-medium text-[#0A0A0A] truncate">{p.projectName || p.clientName}</span>
                      <span className={cn("text-[10px] font-semibold px-1.5 py-0.5 rounded-full", HEALTH_PILL[p.healthStatus || "on_track"])}>
                        {HEALTH_LABELS[p.healthStatus || "on_track"]}
                      </span>
                    </div>
                    {deadline && (
                      <span className={cn("text-[11px] shrink-0 ml-2", deadline.colorClass)}>{deadline.label}</span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Filter bar */}
      <div className="flex items-center gap-2 mb-5 flex-wrap">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#8A8A8A]" />
          <input
            placeholder="Search by client name or project..."
            className="w-full h-10 pl-9 pr-3 text-[13px] bg-white border border-[rgba(0,0,0,0.08)] rounded-[8px] text-[#0A0A0A] placeholder-[#B0B0B0] focus:outline-none focus:border-[rgba(0,0,0,0.20)] transition-colors"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-10 w-[150px] text-[13px] border-[rgba(0,0,0,0.08)] rounded-[8px] bg-white">
            <SelectValue placeholder="All Statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            {Object.entries(STATUS_LABELS).map(([key, label]) => (
              <SelectItem key={key} value={key}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={teamMemberFilter} onValueChange={setTeamMemberFilter}>
          <SelectTrigger className="h-10 w-[160px] text-[13px] border-[rgba(0,0,0,0.08)] rounded-[8px] bg-white">
            <SelectValue placeholder="All Members" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Members</SelectItem>
            {employees.filter((e) => e.isActive).map((e) => (
              <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <button
          onClick={() => {
            const next = viewMode === "table" ? "card" : "table";
            setViewMode(next);
            localStorage.setItem("projectsViewMode", next);
          }}
          className="h-10 w-10 flex items-center justify-center rounded-[8px] border border-[rgba(0,0,0,0.08)] bg-white hover:bg-gray-50 transition-colors shrink-0"
          title={viewMode === "table" ? "Switch to card view" : "Switch to table view"}
        >
          {viewMode === "table"
            ? <LayoutGrid className="h-4 w-4 text-[#8A8A8A]" />
            : <LayoutList className="h-4 w-4 text-[#8A8A8A]" />
          }
        </button>
      </div>

      {/* Projects Table (or Card View) */}
      {viewMode === "table" ? (
        <div className="bg-white rounded-[14px] border border-[rgba(0,0,0,0.08)] overflow-hidden">
          {visibleProjects.length === 0 ? (
            <div className="p-12 text-center">
              <Briefcase className="h-10 w-10 text-[#D0D0D0] mx-auto mb-3" />
              <p className="text-[14px] text-[#8A8A8A]">No projects found</p>
              <p className="text-[12px] text-[#B0B0B0] mt-1">No projects yet. Click + Create Project to get started.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-b border-[rgba(0,0,0,0.06)] hover:bg-transparent bg-[rgba(0,0,0,0.015)]">
                  <TableHead className="text-[10px] font-semibold text-[#8A8A8A] uppercase tracking-wider">Project</TableHead>
                  <TableHead className="text-[10px] font-semibold text-[#8A8A8A] uppercase tracking-wider">Client</TableHead>
                  <TableHead className="text-[10px] font-semibold text-[#8A8A8A] uppercase tracking-wider">Status</TableHead>
                  <TableHead className="text-[10px] font-semibold text-[#8A8A8A] uppercase tracking-wider">Health</TableHead>
                  <TableHead className="text-[10px] font-semibold text-[#8A8A8A] uppercase tracking-wider">Progress</TableHead>
                  <TableHead className="text-[10px] font-semibold text-[#8A8A8A] uppercase tracking-wider">Assigned To</TableHead>
                  <TableHead className="text-[10px] font-semibold text-[#8A8A8A] uppercase tracking-wider">Deadline</TableHead>
                  <TableHead className="text-[10px] font-semibold text-[#8A8A8A] uppercase tracking-wider">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleProjects.map((project) => {
                  const deadline = getDeadlineInfo(project.expectedEndDate);
                  const projType = (project as any).projectType as string | undefined;
                  return (
                    <TableRow
                      key={project.id}
                      className="cursor-pointer hover:bg-[rgba(0,0,0,0.02)] border-b border-[rgba(0,0,0,0.04)]"
                      onClick={() => openDetails(project)}
                    >
                      <TableCell>
                        <div className="text-[14px] font-semibold text-[#0A0A0A]">
                          {project.projectName || project.clientName}
                        </div>
                        {projType && (
                          <span className={cn("text-[9px] font-semibold px-1.5 py-0.5 rounded-full mt-0.5 inline-block", PROJECT_TYPE_BADGE[projType] || "bg-[#F0F0F0] text-[#8A8A8A]")}>
                            {projType}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="text-[13px] font-medium text-[#0A0A0A]">{project.clientName}</div>
                        <div className="text-[11px] text-[#8A8A8A]">{project.clientPhone}</div>
                      </TableCell>
                      <TableCell>
                        <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full", STATUS_PILL[project.status] || "bg-[#F0F0F0] text-[#8A8A8A]")}>
                          {STATUS_LABELS[project.status] || project.status}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full", HEALTH_PILL[project.healthStatus || "on_track"])}>
                          {HEALTH_LABELS[project.healthStatus || "on_track"]}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-1.5 bg-[rgba(0,0,0,0.06)] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#E8A020] rounded-full transition-all"
                              style={{ width: `${project.projectProgress || 0}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-medium text-[#8A8A8A]">{project.projectProgress || 0}%</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        {project.assignedTo ? (
                          <div className="flex items-center gap-1.5">
                            <div className="h-5 w-5 rounded-full bg-[#E8A020]/20 flex items-center justify-center text-[#E8A020] text-[10px] font-bold">
                              {(employees.find(e => e.id === project.assignedTo)?.name || "?").charAt(0)}
                            </div>
                            <span className="text-[13px] text-[#0A0A0A]">
                              {employees.find(e => e.id === project.assignedTo)?.name || "Unassigned"}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[12px] text-[#B0B0B0] italic">Unassigned</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {deadline ? (
                          <div>
                            <div className="text-[11px] text-[#8A8A8A]">{formatDate(project.expectedEndDate)}</div>
                            <div className={cn("text-[10px]", deadline.colorClass)}>{deadline.label}</div>
                          </div>
                        ) : (
                          <span className="text-[12px] text-[#B0B0B0] italic">No deadline</span>
                        )}
                      </TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <button
                          className="flex items-center gap-1 text-[12px] font-medium text-[#8A8A8A] hover:text-[#0A0A0A] border border-[rgba(0,0,0,0.08)] rounded-[6px] px-2.5 py-1 hover:border-[rgba(0,0,0,0.16)] transition-all"
                          onClick={() => openDetails(project)}
                        >
                          <Eye className="h-3 w-3" />
                          View
                        </button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>
      ) : (
        /* ── Card View ── */
        <div>
          {visibleProjects.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-[14px] border border-[rgba(0,0,0,0.08)]">
              <Briefcase className="h-10 w-10 text-[#D0D0D0] mx-auto mb-3" />
              <p className="text-[14px] text-[#8A8A8A]">No projects found</p>
              <p className="text-[12px] text-[#B0B0B0] mt-1">No projects yet. Click + Create Project to get started.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {visibleProjects.map((project) => {
                const deadline = getDeadlineInfo(project.expectedEndDate);
                const projType = (project as any).projectType as string | undefined;
                const gradient = PROJECT_TYPE_GRADIENT[projType || ""] || "from-gray-300 to-gray-400";
                const designer  = employees.find(e => e.id === project.assignedDesigner);
                const supervisor = employees.find(e => e.id === project.assignedSupervisor);
                const manager   = employees.find(e => e.id === project.assignedTo);
                return (
                  <div
                    key={project.id}
                    className="bg-white rounded-[14px] border border-[rgba(0,0,0,0.08)] overflow-hidden cursor-pointer hover:shadow-md transition-shadow"
                    onClick={() => openDetails(project)}
                  >
                    {/* Cover */}
                    <div className={cn("relative h-32 bg-gradient-to-br", gradient)}>
                      {projType && (
                        <span className={cn("absolute top-2 right-2 text-[9px] font-semibold px-2 py-0.5 rounded-full backdrop-blur-sm bg-white/80", PROJECT_TYPE_BADGE[projType] || "bg-white/80 text-[#8A8A8A]")}>
                          {projType}
                        </span>
                      )}
                      <div className="absolute inset-0 flex items-center justify-center opacity-20">
                        <Building2 className="h-16 w-16 text-white" />
                      </div>
                    </div>
                    <div className="p-4 space-y-3">
                      <div>
                        <h3 className="text-[14px] font-bold text-[#0A0A0A] truncate">{project.projectName || project.clientName}</h3>
                        <p className="text-[12px] text-[#8A8A8A] truncate">{project.clientName}{project.clientPhone ? ` · ${project.clientPhone}` : ""}</p>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full", STATUS_PILL[project.status] || "bg-[#F0F0F0] text-[#8A8A8A]")}>
                          {STATUS_LABELS[project.status] || project.status}
                        </span>
                        <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full", HEALTH_PILL[project.healthStatus || "on_track"])}>
                          {HEALTH_LABELS[project.healthStatus || "on_track"]}
                        </span>
                      </div>
                      {/* Progress */}
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] text-[#8A8A8A]">Progress</span>
                          <span className="text-[10px] font-medium text-[#0A0A0A]">{project.projectProgress || 0}%</span>
                        </div>
                        <div className="w-full h-1.5 bg-[rgba(0,0,0,0.06)] rounded-full overflow-hidden">
                          <div className="h-full bg-[#E8A020] rounded-full" style={{ width: `${project.projectProgress || 0}%` }} />
                        </div>
                      </div>
                      {/* Deadline */}
                      {deadline && (
                        <div className="flex items-center gap-1.5">
                          <CalendarDays className="h-3 w-3 text-[#8A8A8A]" />
                          <span className="text-[11px] text-[#8A8A8A]">{formatDate(project.expectedEndDate)}</span>
                          <span className={cn("text-[10px]", deadline.colorClass)}>{deadline.label}</span>
                        </div>
                      )}
                      {/* Team avatars */}
                      {(designer || supervisor || manager) && (
                        <div className="flex items-center gap-1.5">
                          <Users className="h-3 w-3 text-[#8A8A8A]" />
                          <div className="flex -space-x-1">
                            {[manager, designer, supervisor].filter(Boolean).slice(0, 3).map((emp, i) => (
                              <div
                                key={i}
                                className="h-6 w-6 rounded-full bg-[#E8A020]/20 border-2 border-white flex items-center justify-center text-[#E8A020] text-[9px] font-bold"
                                title={emp!.name}
                              >
                                {emp!.name.charAt(0)}
                              </div>
                            ))}
                          </div>
                          <span className="text-[11px] text-[#8A8A8A] truncate">
                            {[manager, designer, supervisor].filter(Boolean).map(e => e!.name).join(", ")}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Project Details — right-side drawer */}
      {isDetailsOpen && selectedProject && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 z-40 bg-black/20 backdrop-blur-[2px]"
            onClick={() => setIsDetailsOpen(false)}
          />

          {/* Panel */}
          <div className="fixed right-0 top-0 h-full w-[640px] max-w-full z-50 bg-white shadow-[var(--shadow-modal)] flex flex-col">

            {/* Panel header */}
            <div className="shrink-0 px-6 py-4 border-b border-[rgba(0,0,0,0.08)] flex items-center justify-between">
              <div>
                <h2 className="text-[16px] font-bold text-[#0A0A0A]">
                  {selectedProject.projectName || `${selectedProject.clientName}'s Project`}
                </h2>
                <div className="flex items-center gap-2 mt-1">
                  <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full", STATUS_PILL[selectedProject.status])}>
                    {STATUS_LABELS[selectedProject.status]}
                  </span>
                  <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full", HEALTH_PILL[selectedProject.healthStatus || "on_track"])}>
                    {HEALTH_LABELS[selectedProject.healthStatus || "on_track"]}
                  </span>
                  <span className="text-[12px] text-[#8A8A8A]">{selectedProject.projectProgress || 0}% complete</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Select
                  value={selectedProject.status}
                  onValueChange={(val) => handleStatusChange(selectedProject.id, val)}
                >
                  <SelectTrigger className="h-8 w-[140px] text-[12px] border-[rgba(0,0,0,0.08)] rounded-[8px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(STATUS_LABELS).map(([key, label]) => (
                      <SelectItem key={key} value={key}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {isProjectOwner && (
                  <button
                    onClick={() => setDeleteConfirmOpen(true)}
                    className="p-1.5 hover:bg-red-50 text-[#8A8A8A] hover:text-red-600 rounded-lg transition-colors"
                    title="Delete project"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  onClick={() => { setIsDetailsOpen(false); setEditMode(false); setEditData(null); }}
                  className="p-1.5 hover:bg-[rgba(0,0,0,0.04)] rounded-lg transition-colors"
                >
                  <X className="h-5 w-5 text-[#8A8A8A]" />
                </button>
              </div>
            </div>

            {/* Tabs */}
            <div className="shrink-0 px-6 border-b border-[rgba(0,0,0,0.06)] flex gap-1">
              {(["overview", "phases", "activity", "updates", "finance"] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={cn(
                    "px-4 py-2.5 text-[13px] font-medium capitalize transition-colors border-b-2",
                    activeTab === tab
                      ? "border-[#E8A020] text-[#0A0A0A]"
                      : "border-transparent text-[#8A8A8A] hover:text-[#0A0A0A]"
                  )}
                >
                  {tab}
                </button>
              ))}
            </div>

            {/* Scrollable content */}
            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-5">

              {/* ── Overview Tab ── */}
              {activeTab === "overview" && (
                <>
                  {/* Edit / Save / Cancel bar */}
                  {isProjectOwner && (
                    <div className="flex items-center justify-end gap-2">
                      {editMode ? (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs gap-1"
                            onClick={handleEditCancel}
                          >
                            <X className="h-3 w-3" /> Cancel
                          </Button>
                          <Button
                            size="sm"
                            className="h-7 text-xs bg-[#E8A020] hover:bg-[#D09010] text-white gap-1"
                            onClick={handleEditSave}
                          >
                            <Save className="h-3 w-3" /> Save Changes
                          </Button>
                        </>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs gap-1"
                          onClick={handleEditStart}
                        >
                          <Edit2 className="h-3 w-3" /> Edit
                        </Button>
                      )}
                    </div>
                  )}

                  {/* Client info */}
                  <div className="bg-[rgba(0,0,0,0.02)] rounded-[10px] p-4">
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-[#8A8A8A] mb-3">Client Information</p>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <p className="text-[10px] text-[#8A8A8A] uppercase tracking-wide mb-1">Name</p>
                        {editMode && editData ? (
                          <Input value={editData.clientName} onChange={(e) => setEditData({...editData, clientName: e.target.value})} className="h-8 text-[13px]" />
                        ) : (
                          <p className="text-[13px] font-medium text-[#0A0A0A]">{selectedProject.clientName}</p>
                        )}
                      </div>
                      <div>
                        <p className="text-[10px] text-[#8A8A8A] uppercase tracking-wide mb-1">Phone</p>
                        {editMode && editData ? (
                          <Input value={editData.clientPhone} onChange={(e) => setEditData({...editData, clientPhone: e.target.value})} className="h-8 text-[13px]" />
                        ) : (
                          <p className="text-[13px] font-medium text-[#0A0A0A]">{selectedProject.clientPhone}</p>
                        )}
                      </div>
                      <div>
                        <p className="text-[10px] text-[#8A8A8A] uppercase tracking-wide mb-1">Email</p>
                        {editMode && editData ? (
                          <Input type="email" value={editData.clientEmail} onChange={(e) => setEditData({...editData, clientEmail: e.target.value})} className="h-8 text-[13px]" />
                        ) : (
                          <p className="text-[13px] font-medium text-[#0A0A0A]">{selectedProject.clientEmail}</p>
                        )}
                      </div>
                      <div>
                        <p className="text-[10px] text-[#8A8A8A] uppercase tracking-wide mb-1">City</p>
                        {editMode && editData ? (
                          <Input value={editData.clientCity} onChange={(e) => setEditData({...editData, clientCity: e.target.value})} className="h-8 text-[13px]" />
                        ) : (
                          <p className="text-[13px] font-medium text-[#0A0A0A]">{selectedProject.clientCity || "-"}</p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Project meta */}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="bg-white border border-[rgba(0,0,0,0.08)] rounded-[10px] p-3">
                      <p className="text-[10px] text-[#8A8A8A] uppercase tracking-wide mb-1">Project Name</p>
                      {editMode && editData ? (
                        <Input value={editData.projectName} onChange={(e) => setEditData({...editData, projectName: e.target.value})} className="h-8 text-[13px]" />
                      ) : (
                        <p className="text-[13px] font-bold text-[#0A0A0A]">{selectedProject.projectName || "-"}</p>
                      )}
                    </div>
                    <div className="bg-white border border-[rgba(0,0,0,0.08)] rounded-[10px] p-3">
                      <p className="text-[10px] text-[#8A8A8A] uppercase tracking-wide mb-1">Start Date</p>
                      {editMode && editData ? (
                        <Input type="date" value={editData.startDate} onChange={(e) => setEditData({...editData, startDate: e.target.value})} className="h-8 text-[13px]" />
                      ) : (
                        <p className="text-[13px] font-bold text-[#0A0A0A]">{formatDate(selectedProject.startDate)}</p>
                      )}
                    </div>
                    <div className="bg-white border border-[rgba(0,0,0,0.08)] rounded-[10px] p-3">
                      <p className="text-[10px] text-[#8A8A8A] uppercase tracking-wide mb-1">Target End</p>
                      {editMode && editData ? (
                        <Input type="date" value={editData.endDate} onChange={(e) => setEditData({...editData, endDate: e.target.value})} className="h-8 text-[13px]" />
                      ) : (
                        <p className="text-[13px] font-bold text-[#0A0A0A]">{formatDate(selectedProject.expectedEndDate)}</p>
                      )}
                    </div>
                  </div>

                  {/* Budget + assignment */}
                  <div className="bg-white border border-[rgba(0,0,0,0.08)] rounded-[10px] p-4 flex items-center justify-between">
                    <div>
                      <p className="text-[10px] text-[#8A8A8A] uppercase tracking-wide mb-1">Project Budget</p>
                      {editMode && editData ? (
                        <Input
                          type="number"
                          min="0"
                          value={editData.totalAmount}
                          onChange={(e) => setEditData({...editData, totalAmount: e.target.value})}
                          className="h-9 text-[20px] font-bold w-36"
                        />
                      ) : (
                        <p className="text-[28px] font-bold tabular-nums text-[#0A0A0A]">{formatAmount(selectedProject.totalAmount)}</p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] text-[#8A8A8A] uppercase tracking-wide mb-2">Project Manager</p>
                      <Select
                        value={selectedProject.assignedTo || "unassigned"}
                        onValueChange={(val) => handleAssignProject(selectedProject.id, val)}
                      >
                        <SelectTrigger className="h-8 w-[160px] text-[12px] border-[rgba(0,0,0,0.08)] rounded-[8px]">
                          <SelectValue>
                            {(() => {
                              const emp = employees.find(e => e.id === selectedProject.assignedTo);
                              const isPM = emp?.isActive && (
                                emp.role === "project_manager" || emp.roles?.includes("project_manager") ||
                                emp.role === "manager" || emp.roles?.includes("manager")
                              );
                              return isPM ? emp!.name : "Unassigned";
                            })()}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="unassigned" disabled>Assign PM...</SelectItem>
                          {selectedProject.assignedTo && (
                            <SelectItem value="clear" className="text-red-500">— Clear PM —</SelectItem>
                          )}
                          {employees
                            .filter((e) => e.isActive && (
                              e.role === "project_manager" || e.roles?.includes("project_manager") ||
                              e.role === "manager" || e.roles?.includes("manager")
                            ))
                            .map((emp) => (
                              <SelectItem key={emp.id} value={emp.id}>{emp.name}</SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* Role assignments */}
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-[#8A8A8A] mb-3">Role Assignments</p>
                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <p className="text-[10px] text-[#8A8A8A] uppercase tracking-wide mb-2">Designer</p>
                        <Select
                          value={selectedProject.assignedDesigner || "unassigned"}
                          onValueChange={(val) => val !== "unassigned" && handleAssignRole("designer", val)}
                        >
                          <SelectTrigger className="h-8 text-[12px] border-[rgba(0,0,0,0.08)] rounded-[8px]">
                            <SelectValue>
                              {employees.find(e => e.id === selectedProject.assignedDesigner)?.name || "Unassigned"}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="unassigned" disabled>Assign designer...</SelectItem>
                            {employees
                              .filter((e) => e.isActive && (e.role === "designer" || e.roles?.includes("designer")))
                              .map((emp) => (
                                <SelectItem key={emp.id} value={emp.id}>{emp.name}</SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <p className="text-[10px] text-[#8A8A8A] uppercase tracking-wide mb-2">Supervisor</p>
                        <Select
                          value={selectedProject.assignedSupervisor || "unassigned"}
                          onValueChange={(val) => val !== "unassigned" && handleAssignRole("supervisor", val)}
                        >
                          <SelectTrigger className="h-8 text-[12px] border-[rgba(0,0,0,0.08)] rounded-[8px]">
                            <SelectValue>
                              {employees.find(e => e.id === selectedProject.assignedSupervisor)?.name || "Unassigned"}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="unassigned" disabled>Assign supervisor...</SelectItem>
                            {employees
                              .filter((e) => e.isActive && (e.role === "site_supervisor" || e.roles?.includes("site_supervisor")))
                              .map((emp) => (
                                <SelectItem key={emp.id} value={emp.id}>{emp.name}</SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <p className="text-[10px] text-[#8A8A8A] uppercase tracking-wide mb-2">Accountant</p>
                        <Select
                          value={selectedProject.assignedAccountant || "unassigned"}
                          onValueChange={(val) => val !== "unassigned" && handleAssignRole("accountant", val)}
                        >
                          <SelectTrigger className="h-8 text-[12px] border-[rgba(0,0,0,0.08)] rounded-[8px]">
                            <SelectValue>
                              {employees.find(e => e.id === selectedProject.assignedAccountant)?.name || "Unassigned"}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="unassigned" disabled>Assign accountant...</SelectItem>
                            {employees
                              .filter((e) => e.isActive && (e.role === "accountant" || e.roles?.includes("accountant")))
                              .map((emp) => (
                                <SelectItem key={emp.id} value={emp.id}>{emp.name}</SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>

                  {/* Overall progress */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[13px] font-medium text-[#0A0A0A]">Overall Progress</span>
                      <span className="text-[13px] font-bold tabular-nums text-[#0A0A0A]">{selectedProject.projectProgress || 0}%</span>
                    </div>
                    <div className="w-full h-2 bg-[rgba(0,0,0,0.06)] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#E8A020] rounded-full transition-all"
                        style={{ width: `${selectedProject.projectProgress || 0}%` }}
                      />
                    </div>
                  </div>

                  {/* Project Requirements */}
                  {((selectedProject as any).projectType || (selectedProject as any).carpetArea ||
                    (selectedProject as any).stylePreference || (selectedProject as any).rooms ||
                    (selectedProject as any).specialRequirements || (selectedProject as any).description) && (
                    <div className="bg-[rgba(0,0,0,0.02)] rounded-[10px] p-4 space-y-4">
                      <p className="text-[10px] font-semibold uppercase tracking-widest text-[#8A8A8A]">Project Requirements</p>

                      {/* Type + Carpet Area + Style */}
                      <div className="grid grid-cols-3 gap-3">
                        {(selectedProject as any).projectType && (
                          <div className="bg-white border border-[rgba(0,0,0,0.08)] rounded-[8px] p-2.5">
                            <p className="text-[10px] text-[#8A8A8A] uppercase tracking-wide mb-1">Type</p>
                            <p className="text-[12px] font-semibold text-[#0A0A0A]">{(selectedProject as any).projectType}</p>
                          </div>
                        )}
                        {(selectedProject as any).carpetArea && (
                          <div className="bg-white border border-[rgba(0,0,0,0.08)] rounded-[8px] p-2.5">
                            <p className="text-[10px] text-[#8A8A8A] uppercase tracking-wide mb-1">Carpet Area</p>
                            <p className="text-[12px] font-semibold text-[#0A0A0A]">{(selectedProject as any).carpetArea} sq ft</p>
                          </div>
                        )}
                        {(selectedProject as any).stylePreference && (
                          <div className="bg-white border border-[rgba(0,0,0,0.08)] rounded-[8px] p-2.5">
                            <p className="text-[10px] text-[#8A8A8A] uppercase tracking-wide mb-1">Style</p>
                            <p className="text-[12px] font-semibold text-[#0A0A0A]">{(selectedProject as any).stylePreference}</p>
                          </div>
                        )}
                      </div>

                      {/* Rooms */}
                      {(selectedProject as any).rooms && Object.keys((selectedProject as any).rooms).length > 0 && (
                        <div>
                          <p className="text-[10px] text-[#8A8A8A] uppercase tracking-wide mb-2">Room Requirements</p>
                          <div className="grid grid-cols-3 gap-2">
                            {Object.entries((selectedProject as any).rooms as Record<string, number>).map(([key, val]) => (
                              <div key={key} className="bg-white border border-[rgba(0,0,0,0.08)] rounded-[8px] p-2 text-center">
                                <p className="text-[18px] font-bold text-[#E8A020]">{val}</p>
                                <p className="text-[10px] text-[#8A8A8A] capitalize leading-tight">{key.replace(/_/g, " ")}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Description */}
                      {(selectedProject as any).description && (
                        <div>
                          <p className="text-[10px] text-[#8A8A8A] uppercase tracking-wide mb-1">Description</p>
                          <p className="text-[12px] text-[#3A3A3A] leading-relaxed">{(selectedProject as any).description}</p>
                        </div>
                      )}

                      {/* Special Requirements */}
                      {(selectedProject as any).specialRequirements && (
                        <div className="bg-amber-50 border border-amber-200 rounded-[8px] p-3">
                          <p className="text-[10px] font-semibold text-amber-700 uppercase tracking-wide mb-1">Special Requirements</p>
                          <p className="text-[12px] text-amber-800 leading-relaxed">{(selectedProject as any).specialRequirements}</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Client Access */}
                  {(roles.includes("owner") || roles.includes("admin")) && (
                    <div className="bg-white border border-[rgba(0,0,0,0.08)] rounded-[10px] p-4">
                      <div className="flex items-center justify-between mb-3">
                        <p className="text-[10px] font-semibold uppercase tracking-widest text-[#8A8A8A] flex items-center gap-1.5">
                          <KeyRound className="h-3 w-3" /> Client Access
                        </p>
                        {!(selectedProject as any).clientAccessEmail && (
                          <Button
                            size="sm"
                            className="h-7 text-xs bg-[#0A0A0A] text-white hover:bg-[#1A1A1A] gap-1"
                            onClick={() => {
                              setClientAccessEmail(selectedProject.clientEmail || "");
                              setClientAccessResult(null);
                              setClientAccessOpen(true);
                            }}
                          >
                            <UserPlus className="h-3 w-3" /> Give Access
                          </Button>
                        )}
                      </div>
                      {(selectedProject as any).clientAccessEmail ? (
                        <div className="flex items-center gap-2 text-xs text-emerald-700">
                          <CheckCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>Access granted to <strong>{(selectedProject as any).clientAccessEmail}</strong></span>
                        </div>
                      ) : (
                        <p className="text-xs text-[#8A8A8A]">Client has not been granted portal access yet.</p>
                      )}
                    </div>
                  )}
                </>
              )}

              {/* ── Phases Tab ── */}
              {activeTab === "phases" && (
                <div className="space-y-3">
                  {selectedProject.phases.map((phase) => (
                    <div
                      key={phase.id}
                      className={cn(
                        "border rounded-[10px] overflow-hidden",
                        phase.status === "in_progress"
                          ? "border-l-4 border-l-[#E8A020] border-[rgba(0,0,0,0.08)]"
                          : phase.status === "completed"
                          ? "border-l-4 border-l-[#1A7A47] border-[rgba(0,0,0,0.08)]"
                          : "border-[rgba(0,0,0,0.08)]"
                      )}
                    >
                      <button
                        onClick={() => togglePhase(phase.id)}
                        className="w-full flex items-center justify-between p-4 bg-[rgba(0,0,0,0.02)] hover:bg-[rgba(0,0,0,0.04)] transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          {expandedPhases.has(phase.id) ? (
                            <ChevronDown className="h-4 w-4 text-[#8A8A8A]" />
                          ) : (
                            <ChevronRight className="h-4 w-4 text-[#8A8A8A]" />
                          )}
                          <span className="text-[13px] font-semibold text-[#0A0A0A]">{phase.name}</span>
                          <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full", STATUS_PILL[phase.status] || "bg-[#F0F0F0] text-[#8A8A8A]")}>
                            {STATUS_LABELS[phase.status] || phase.status}
                          </span>
                          {phase.isDelayed && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FFF0F0] text-[#B83232]">Delayed</span>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="w-20 h-1.5 bg-[rgba(0,0,0,0.06)] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#E8A020] rounded-full"
                              style={{ width: `${phase.progressPercentage || 0}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-medium text-[#8A8A8A] w-8">{phase.progressPercentage || 0}%</span>
                        </div>
                      </button>

                      {expandedPhases.has(phase.id) && (
                        <div className="p-3 space-y-2">
                          {phase.tasks.map((task) => (
                            <div key={task.id} className="bg-white border border-[rgba(0,0,0,0.06)] rounded-[8px]">
                              <div className="flex items-center justify-between p-3">
                                <div className="flex items-center gap-2 min-w-0">
                                  {task.status === "completed" ? (
                                    <CheckCircle className="h-4 w-4 text-[#1A7A47] shrink-0" />
                                  ) : task.isOverdue ? (
                                    <AlertTriangle className="h-4 w-4 text-[#B83232] shrink-0" />
                                  ) : task.status === "in_progress" ? (
                                    <Clock className="h-4 w-4 text-[#1D6FA4] shrink-0" />
                                  ) : (
                                    <div className="h-4 w-4 rounded-full border-2 border-[rgba(0,0,0,0.16)] shrink-0" />
                                  )}
                                  <span className={cn(
                                    "text-[13px] truncate",
                                    task.status === "completed" ? "text-[#B0B0B0] line-through" : "text-[#0A0A0A]"
                                  )}>
                                    {task.name}
                                  </span>
                                  {task.isOverdue && (
                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[#FFF0F0] text-[#B83232] shrink-0">Overdue</span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  {/* Progress slider */}
                                  <div className="flex items-center gap-1.5">
                                    <input
                                      type="range"
                                      min={0}
                                      max={100}
                                      step={10}
                                      value={task.progress ?? 0}
                                      onChange={(e) =>
                                        handleTaskProgressChange(
                                          selectedProject.id,
                                          phase.id,
                                          task.id,
                                          Number(e.target.value)
                                        )
                                      }
                                      className="w-16 h-1.5 accent-[#E8A020]"
                                      onClick={(e) => e.stopPropagation()}
                                    />
                                    <span className="text-[10px] font-medium text-[#8A8A8A] w-7">{task.progress ?? 0}%</span>
                                  </div>

                                  {/* Attachment button */}
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleFileUpload(selectedProject.id, phase.id, task.id);
                                    }}
                                    className="p-1 hover:bg-[rgba(0,0,0,0.04)] rounded transition-colors"
                                    title="Upload file"
                                  >
                                    <Paperclip className="h-3.5 w-3.5 text-[#8A8A8A]" />
                                  </button>

                                  {/* Comment toggle */}
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setOpenCommentTaskId(openCommentTaskId === task.id ? null : task.id);
                                    }}
                                    className="p-1 hover:bg-[rgba(0,0,0,0.04)] rounded transition-colors relative"
                                    title="Comments"
                                  >
                                    <MessageSquare className="h-3.5 w-3.5 text-[#8A8A8A]" />
                                    {(task.comments?.length || 0) > 0 && (
                                      <span className="absolute -top-1 -right-1 h-3.5 w-3.5 bg-[#E8A020] text-white text-[8px] rounded-full flex items-center justify-center">
                                        {task.comments.length}
                                      </span>
                                    )}
                                  </button>

                                  {task.dueDate && (
                                    <span className="text-[11px] text-[#8A8A8A]">{formatDate(task.dueDate)}</span>
                                  )}
                                  <Select
                                    value={task.status}
                                    onValueChange={(val) => handleTaskStatusChange(selectedProject.id, phase.id, task.id, val)}
                                  >
                                    <SelectTrigger className="h-7 w-[110px] text-[11px] border-[rgba(0,0,0,0.08)] rounded-[6px]">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {TASK_STATUS_OPTIONS.map((s) => (
                                        <SelectItem key={s} value={s} className="capitalize">{s.replace(/_/g, " ")}</SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                              </div>

                              {/* Attachments list */}
                              {(task.attachments?.length || 0) > 0 && (
                                <div className="px-3 pb-2 flex flex-wrap gap-2 items-center">
                                  {task.attachments.map((att, idx) => {
                                    const isImage = /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(att.url) || att.url.includes("cloudinary");
                                    const isYouTube = att.url.includes("youtube.com") || att.url.includes("youtu.be");
                                    if (isImage) {
                                      return (
                                        <a key={idx} href={att.url} target="_blank" rel="noopener noreferrer" title={att.name}>
                                          {/* eslint-disable-next-line @next/next/no-img-element */}
                                          <img
                                            src={att.url}
                                            alt={att.name}
                                            className="h-12 w-12 object-cover rounded border border-[rgba(0,0,0,0.08)] hover:opacity-80 transition-opacity"
                                          />
                                        </a>
                                      );
                                    }
                                    if (isYouTube) {
                                      return (
                                        <a
                                          key={idx}
                                          href={att.url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white bg-[#CC0000] hover:bg-[#AA0000] px-2.5 py-1 rounded-[6px] transition-colors"
                                        >
                                          ▶ YouTube
                                        </a>
                                      );
                                    }
                                    return (
                                      <a
                                        key={idx}
                                        href={att.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-[11px] text-[#1D6FA4] hover:text-[#0F4A7A] bg-[#E8F4FD] px-2 py-0.5 rounded"
                                      >
                                        <Paperclip className="h-3 w-3" />
                                        {att.name}
                                      </a>
                                    );
                                  })}
                                </div>
                              )}

                              {/* Comment panel */}
                              {openCommentTaskId === task.id && (
                                <div className="border-t border-[rgba(0,0,0,0.06)] px-3 py-3 space-y-2 bg-[rgba(0,0,0,0.015)]">
                                  {(task.comments?.length || 0) > 0 && (
                                    <div className="space-y-2 max-h-40 overflow-y-auto">
                                      {task.comments.map((c) => (
                                        <div key={c.id} className="text-[12px]">
                                          <div className="flex items-center gap-2">
                                            <span className="font-medium text-[#0A0A0A]">{c.authorName}</span>
                                            {c.isInternal && (
                                              <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-[#FFF8E8] text-[#A0700A]">Internal</span>
                                            )}
                                            <span className="text-[#B0B0B0]">{formatDateTime(c.createdAt)}</span>
                                          </div>
                                          <p className="text-[#4A4A4A] mt-0.5">{c.text}</p>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                  <div className="flex items-center gap-2">
                                    <input
                                      value={commentText}
                                      onChange={(e) => setCommentText(e.target.value)}
                                      placeholder="Add a comment..."
                                      className="flex-1 h-7 text-[12px] bg-white border border-[rgba(0,0,0,0.08)] rounded-[6px] px-2 focus:outline-none focus:border-[rgba(0,0,0,0.16)] placeholder-[#B0B0B0]"
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter" && !e.shiftKey) {
                                          e.preventDefault();
                                          handleAddComment(selectedProject.id, phase.id, task.id);
                                        }
                                      }}
                                    />
                                    <label className="flex items-center gap-1 text-[10px] text-[#8A8A8A] cursor-pointer whitespace-nowrap">
                                      <input
                                        type="checkbox"
                                        checked={commentIsInternal}
                                        onChange={(e) => setCommentIsInternal(e.target.checked)}
                                        className="h-3 w-3"
                                      />
                                      Internal
                                    </label>
                                    <button
                                      onClick={() => handleAddComment(selectedProject.id, phase.id, task.id)}
                                      className="p-1 hover:bg-[rgba(0,0,0,0.06)] rounded transition-colors"
                                    >
                                      <Send className="h-3.5 w-3.5 text-[#E8A020]" />
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* ── Activity Tab ── */}
              {activeTab === "activity" && (
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-[#8A8A8A] mb-4">Activity Log</p>

                  {activityLog.length === 0 && (!selectedProject.timeline || selectedProject.timeline.length === 0) ? (
                    <div className="text-center py-10">
                      <Activity className="h-10 w-10 mx-auto mb-3 text-[#D0D0D0]" />
                      <p className="text-[14px] text-[#8A8A8A]">No activity yet</p>
                      <p className="text-[12px] text-[#B0B0B0] mt-1">Activity will appear here as tasks are completed, phases progress, and roles are assigned.</p>
                    </div>
                  ) : (
                    <>
                      {/* Detailed activity log from project_activity_log table */}
                      {activityLog.length > 0 && (
                        <div className="space-y-2 mb-6">
                          {activityLog.map((entry) => (
                            <div key={entry.id} className="flex items-start justify-between bg-[rgba(0,0,0,0.02)] rounded-[8px] p-3 gap-3">
                              <div className="flex items-start gap-3 min-w-0">
                                <div className="h-2 w-2 rounded-full bg-[#E8A020] mt-1.5 shrink-0" />
                                <div className="min-w-0">
                                  <p className="text-[13px] text-[#0A0A0A]">{entry.action}</p>
                                  {entry.performedByName && (
                                    <p className="text-[11px] text-[#8A8A8A]">by {entry.performedByName}</p>
                                  )}
                                </div>
                              </div>
                              <span className="text-[11px] text-[#B0B0B0] whitespace-nowrap shrink-0">{formatDateTime(entry.timestamp)}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Project timeline (embedded array, if any) */}
                      {selectedProject.timeline && selectedProject.timeline.length > 0 && (
                        <>
                          <p className="text-[10px] font-semibold uppercase tracking-widest text-[#8A8A8A] mb-3">Project Timeline</p>
                          <div className="relative pl-4 border-l-2 border-[rgba(0,0,0,0.08)] space-y-4">
                            {selectedProject.timeline.map((event, idx) => (
                              <div key={idx} className="relative">
                                <div className="absolute -left-[21px] top-1 h-3 w-3 rounded-full bg-[#E8A020] border-2 border-white" />
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <p className="text-[13px] font-medium text-[#0A0A0A]">{event.action}</p>
                                    {event.note && (
                                      <p className="text-[12px] text-[#8A8A8A] mt-0.5 italic">&quot;{event.note}&quot;</p>
                                    )}
                                  </div>
                                  <span className="text-[11px] text-[#B0B0B0] whitespace-nowrap">{formatDateTime(event.timestamp)}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* ── Site Updates Tab ── */}
              {activeTab === "updates" && (
                <SiteUpdatesPanel
                  projectId={selectedProject.id}
                  activityLog={activityLog}
                  formatDateTime={formatDateTime}
                />
              )}

              {/* ── Finance Tab ── */}
              {activeTab === "finance" && financeSummary && (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-3">
                    <div className="bg-white border border-[rgba(0,0,0,0.08)] rounded-[10px] p-3">
                      <p className="text-[10px] text-[#8A8A8A] uppercase tracking-wide mb-1">Total Invoiced</p>
                      <p className="text-[20px] font-bold tabular-nums text-[#0A0A0A]">{formatAmount(financeSummary.totalInvoiced)}</p>
                    </div>
                    <div className="bg-white border border-[rgba(0,0,0,0.08)] rounded-[10px] p-3">
                      <p className="text-[10px] text-[#8A8A8A] uppercase tracking-wide mb-1">Received</p>
                      <p className="text-[20px] font-bold tabular-nums text-[#1A7A47]">{formatAmount(financeSummary.totalReceived)}</p>
                    </div>
                    <div className="bg-white border border-[rgba(0,0,0,0.08)] rounded-[10px] p-3">
                      <p className="text-[10px] text-[#8A8A8A] uppercase tracking-wide mb-1">Outstanding</p>
                      <p className="text-[20px] font-bold tabular-nums text-[#A0700A]">{formatAmount(financeSummary.outstanding)}</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="bg-white border border-[rgba(0,0,0,0.08)] rounded-[10px] p-3">
                      <p className="text-[10px] text-[#8A8A8A] uppercase tracking-wide mb-1">Vendor Bills</p>
                      <p className="text-[20px] font-bold tabular-nums text-[#0A0A0A]">{formatAmount(financeSummary.totalVendorBills)}</p>
                    </div>
                    <div className="bg-white border border-[rgba(0,0,0,0.08)] rounded-[10px] p-3">
                      <p className="text-[10px] text-[#8A8A8A] uppercase tracking-wide mb-1">Paid to Vendors</p>
                      <p className="text-[20px] font-bold tabular-nums text-[#0A0A0A]">{formatAmount(financeSummary.totalPaidToVendors)}</p>
                    </div>
                    <div className="bg-white border border-[rgba(0,0,0,0.08)] rounded-[10px] p-3">
                      <p className="text-[10px] text-[#8A8A8A] uppercase tracking-wide mb-1">Remaining Payable</p>
                      <p className="text-[20px] font-bold tabular-nums text-[#B83232]">{formatAmount(financeSummary.remainingPayable)}</p>
                    </div>
                  </div>

                  {financeSummary.invoices.length > 0 && (
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-widest text-[#8A8A8A] mb-3">Invoices</p>
                      <div className="space-y-2">
                        {financeSummary.invoices.map((inv) => (
                          <div key={inv.id} className="flex items-center justify-between bg-[rgba(0,0,0,0.02)] rounded-[8px] p-3">
                            <div>
                              <span className="text-[13px] font-medium text-[#0A0A0A]">{inv.invoiceNumber}</span>
                              <span className="text-[11px] text-[#8A8A8A] ml-2">{inv.clientName}</span>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="text-[13px] font-bold tabular-nums text-[#0A0A0A]">{formatAmount(inv.amount)}</span>
                              <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full", STATUS_PILL[inv.status] || "bg-[#F0F0F0] text-[#8A8A8A]")}>
                                {inv.status}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {financeSummary.vendorBills.length > 0 && (
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-widest text-[#8A8A8A] mb-3">Vendor Bills</p>
                      <div className="space-y-2">
                        {financeSummary.vendorBills.map((bill) => (
                          <div key={bill.id} className="flex items-center justify-between bg-[rgba(0,0,0,0.02)] rounded-[8px] p-3">
                            <span className="text-[13px] font-medium text-[#0A0A0A]">{bill.vendorName}</span>
                            <div className="flex items-center gap-3">
                              <span className="text-[13px] font-bold tabular-nums text-[#0A0A0A]">{formatAmount(bill.amount)}</span>
                              <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full", STATUS_PILL[bill.status] || "bg-[#F0F0F0] text-[#8A8A8A]")}>
                                {bill.status}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {financeSummary.invoices.length === 0 && financeSummary.vendorBills.length === 0 && (
                    <div className="text-center py-8">
                      <IndianRupee className="h-10 w-10 mx-auto mb-3 text-[#D0D0D0]" />
                      <p className="text-[14px] text-[#8A8A8A]">No financial records yet</p>
                      <p className="text-[12px] text-[#B0B0B0] mt-1">Create invoices and vendor bills from the Finance page</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Delete Confirm Dialog */}
      <Dialog open={deleteConfirmOpen} onOpenChange={(v) => { if (!v) setDeleteConfirmOpen(false); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <Trash2 className="h-4 w-4" /> Delete Project
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to delete <strong>{selectedProject?.projectName || selectedProject?.clientName}</strong>?
              This will permanently remove all phases, tasks, files, and comments. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setDeleteConfirmOpen(false)} disabled={deletingProject}>
              Cancel
            </Button>
            <Button
              className="bg-red-600 hover:bg-red-700 text-white gap-1.5"
              disabled={deletingProject}
              onClick={handleDeleteProject}
            >
              {deletingProject ? <><Loader2 className="h-4 w-4 animate-spin" /> Deleting…</> : "Delete Project"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Client Access Modal */}
      <Dialog open={clientAccessOpen} onOpenChange={v => { if (!v) { setClientAccessOpen(false); setClientAccessResult(null); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-blue-600" /> Give Client Access
            </DialogTitle>
            <DialogDescription>
              The client will receive login credentials for their project portal.
            </DialogDescription>
          </DialogHeader>

          {clientAccessResult ? (
            <div className="space-y-4 pt-2">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-sm text-emerald-800 space-y-2">
                <p className="font-semibold flex items-center gap-1.5"><CheckCircle className="h-4 w-4" /> Access granted!</p>
                {clientAccessResult.tempPassword && (
                  <div>
                    <p>Temporary password: <strong className="font-mono">{clientAccessResult.tempPassword}</strong></p>
                    <p className="text-xs mt-1 text-emerald-600">Share this with the client. They can change it after logging in.</p>
                  </div>
                )}
              </div>
              <div className="flex justify-end">
                <Button onClick={() => { setClientAccessOpen(false); setClientAccessResult(null); }}>Done</Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3 pt-2">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-600">Client Email *</label>
                <Input
                  type="email"
                  placeholder="client@example.com"
                  value={clientAccessEmail}
                  onChange={e => setClientAccessEmail(e.target.value)}
                />
              </div>
              <p className="text-xs text-gray-400">
                A new account will be created (or an existing account will be linked) for this email.
              </p>
              <div className="flex justify-end gap-2 pt-1">
                <Button variant="ghost" onClick={() => setClientAccessOpen(false)}>Cancel</Button>
                <Button
                  className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
                  disabled={clientAccessSaving || !clientAccessEmail}
                  onClick={handleGiveClientAccess}
                >
                  {clientAccessSaving ? <><Loader2 className="h-4 w-4 animate-spin" />Granting...</> : "Grant Access"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Site Updates Panel ──────────────────────────────────────────────────────

function SiteUpdatesPanel({
  projectId,
  activityLog,
  formatDateTime,
}: {
  projectId: string;
  activityLog: Array<{ id: string; action: string; performedByName?: string; metadata?: any; timestamp: string }>;
  formatDateTime: (t: any) => string;
}) {
  const siteUpdates = activityLog.filter(e => e.action === "site_update");
  const issueReports = activityLog.filter(e => e.action === "issue_report");

  // Group site_update by date
  const byDate: Record<string, typeof siteUpdates> = {};
  siteUpdates.forEach(e => {
    const key = e.timestamp?.slice(0, 10) ?? "unknown";
    if (!byDate[key]) byDate[key] = [];
    byDate[key].push(e);
  });
  const sortedDates = Object.keys(byDate).sort((a, b) => b.localeCompare(a));

  return (
    <div className="space-y-5">
      {/* Issue Reports */}
      {issueReports.length > 0 && (
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-red-500 mb-3">
            Issues Reported ({issueReports.length})
          </p>
          <div className="space-y-2">
            {issueReports.map(e => (
              <div key={e.id} className="bg-red-50 border border-red-200 rounded-[10px] p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[12px] font-bold text-red-700">{e.metadata?.issue_type ?? "Issue"}</p>
                    {e.metadata?.description && (
                      <p className="text-[12px] text-[#4A4A4A] mt-0.5">{e.metadata.description}</p>
                    )}
                    <p className="text-[11px] text-[#8A8A8A] mt-1">by {e.performedByName ?? "Supervisor"}</p>
                  </div>
                  <span className="text-[11px] text-[#B0B0B0] whitespace-nowrap shrink-0">{formatDateTime(e.timestamp)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Daily site updates */}
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-widest text-[#8A8A8A] mb-3">
          Site Updates {siteUpdates.length > 0 ? `(${siteUpdates.length})` : ""}
        </p>

        {siteUpdates.length === 0 ? (
          <div className="text-center py-10 bg-[rgba(0,0,0,0.02)] rounded-[10px]">
            <div className="h-10 w-10 mx-auto mb-3 bg-[#F0F0F0] rounded-full flex items-center justify-center">
              <span className="text-lg">📸</span>
            </div>
            <p className="text-[14px] text-[#8A8A8A]">No site updates yet</p>
            <p className="text-[12px] text-[#B0B0B0] mt-1">Updates will appear here as the supervisor submits daily progress.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {sortedDates.map(dateKey => {
              const entries = byDate[dateKey];
              const label = new Date(dateKey + "T12:00:00").toLocaleDateString("en-IN", {
                weekday: "long", day: "numeric", month: "long", year: "numeric",
              });
              return (
                <div key={dateKey}>
                  <p className="text-[11px] font-bold text-[#8A8A8A] mb-2 flex items-center gap-2">
                    <span className="h-px flex-1 bg-[rgba(0,0,0,0.06)]" />
                    {label}
                    <span className="h-px flex-1 bg-[rgba(0,0,0,0.06)]" />
                  </p>
                  <div className="space-y-3">
                    {entries.map(e => {
                      const photos: string[] = e.metadata?.photo_urls ?? [];
                      const note: string = e.metadata?.note ?? "";
                      const time = new Date(e.timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
                      return (
                        <div key={e.id} className="bg-white border border-[rgba(0,0,0,0.08)] rounded-[10px] p-3 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <div className="h-6 w-6 rounded-full bg-orange-100 flex items-center justify-center text-[10px] font-bold text-orange-700">
                                {(e.performedByName ?? "S")[0].toUpperCase()}
                              </div>
                              <p className="text-[12px] font-semibold text-[#0A0A0A]">{e.performedByName ?? "Supervisor"}</p>
                            </div>
                            <span className="text-[11px] text-[#B0B0B0]">{time}</span>
                          </div>
                          {photos.length > 0 && (
                            <div className="grid grid-cols-3 gap-1.5">
                              {photos.map((url, i) => (
                                <a key={i} href={url} target="_blank" rel="noreferrer">
                                  <img
                                    src={url}
                                    alt="site photo"
                                    className="h-20 w-full object-cover rounded-[8px] border border-[rgba(0,0,0,0.06)] hover:opacity-90 transition-opacity"
                                  />
                                </a>
                              ))}
                            </div>
                          )}
                          {note && <p className="text-[13px] text-[#4A4A4A] leading-relaxed">{note}</p>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

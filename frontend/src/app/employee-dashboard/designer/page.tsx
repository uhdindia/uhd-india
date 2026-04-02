"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase/client";
import { getEmployeeSession, clearEmployeeSession } from "@/lib/employeeSession";

import {
  Loader2, LogOut, Briefcase, CheckCircle, Clock,
  MessageSquare, Paperclip, Send, Upload, Calendar, Image as ImageIcon,
  ChevronDown, ChevronRight, X, FileText, Box, LayoutTemplate,
  TrendingUp, FolderOpen, Eye,
} from "lucide-react";
import { Textarea } from "@/components/ui/textarea";

// ─── Types ──────────────────────────────────────────────────────────────────

interface DesignerInfo { id: string; name: string; email: string; }

interface Attachment { url: string; name: string; category?: string; }

interface Comment { text: string; author: string; at: string; }

interface Task {
  id: string;
  title: string;
  status: "pending" | "in_progress" | "completed";
  dueDate?: string;
  comments?: Comment[];
  attachments?: Attachment[];
}

interface Phase { id: string; name: string; tasks: Task[]; }

interface Project {
  id: string;
  name: string;
  clientName: string;
  clientPhone?: string;
  clientEmail?: string;
  clientCity?: string;
  projectType?: string;
  carpetArea?: number | null;
  status: string;
  startDate?: string;
  expected_end_date?: string;
  phases: Phase[];
  totalBudget?: number;
  healthStatus?: string;
  rooms?: Record<string, number> | null;
  stylePreference?: string;
  specialRequirements?: string;
  description?: string;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const STATUS_STYLE: Record<string, string> = {
  planning:    "bg-indigo-100 text-indigo-700 border-indigo-200",
  in_progress: "bg-blue-100  text-blue-700  border-blue-200",
  on_hold:     "bg-amber-100 text-amber-700 border-amber-200",
  completed:   "bg-green-100 text-green-700 border-green-200",
  cancelled:   "bg-red-100   text-red-700   border-red-200",
};


const TASK_STYLE: Record<string, string> = {
  pending:     "bg-gray-100   text-gray-600",
  in_progress: "bg-amber-100  text-amber-700",
  completed:   "bg-green-100  text-green-700",
};

const HEALTH_DOT: Record<string, string> = {
  on_track: "bg-green-500",
  at_risk:  "bg-amber-500",
  delayed:  "bg-red-500",
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmt(d?: string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function fmtAmount(n: number) {
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `₹${Math.round(n / 1000)}K`;
  return `₹${n}`;
}

function progress(phases: Phase[]) {
  const all = phases.flatMap(p => p.tasks ?? []);
  if (!all.length) return 0;
  return Math.round((all.filter(t => t.status === "completed").length / all.length) * 100);
}

// Designer only works on design-related phases
const DESIGN_PHASE_KEYWORDS = ["design", "planning", "concept", "render"];
function isDesignPhase(name: string) {
  const n = name.toLowerCase();
  return DESIGN_PHASE_KEYWORDS.some(k => n.includes(k));
}

function deadlineBadge(expected_end_date?: string) {
  if (!expected_end_date) return null;
  const diff = Math.ceil((new Date(expected_end_date).getTime() - Date.now()) / 86400000);
  if (diff < 0)  return { label: "Overdue",        cls: "bg-red-100 text-red-700" };
  if (diff <= 3) return { label: `${diff}d left`,  cls: "bg-red-100 text-red-700" };
  if (diff <= 7) return { label: `${diff}d left`,  cls: "bg-amber-100 text-amber-700" };
  return             { label: `${diff}d left`,      cls: "bg-gray-100 text-gray-600" };
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function DesignerDashboard() {
  const router = useRouter();
  const [designer, setDesigner]   = useState<DesignerInfo | null>(null);
  const [loading, setLoading]     = useState(true);
  const [projects, setProjects]   = useState<Project[]>([]);
  const [selected, setSelected]   = useState<Project | null>(null);
  const [activeTab, setActiveTab] = useState<"tasks" | "uploads" | "comments" | "brief">("tasks");

  // Task actions
  const [taskUpdating, setTaskUpdating] = useState<string | null>(null);
  const [expandedPhases, setExpandedPhases] = useState<Set<string>>(new Set());

  // Upload
  const [uploadingTask, setUploadingTask] = useState<string | null>(null);

  // Comment
  const [commentTask, setCommentTask] = useState<string | null>(null);
  const [commentText, setCommentText] = useState("");
  const [savingComment, setSavingComment] = useState(false);

  // Lazy detail loading (attachments + comments fetched when project is opened)
  const [detailLoading, setDetailLoading] = useState(false);

  // Cache session token — avoids calling getSession() on every task click
  const tokenRef = useRef<string | null>(null);

  const supabase = getSupabase();

  // ── Init ──────────────────────────────────────────────────────────────────

  useEffect(() => {
    let active = true;

    async function init() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) { router.push("/login"); return; }

        tokenRef.current = session.access_token;

        // 1. Try localStorage cache first
        let empInfo: DesignerInfo | null = null;
        const stored = getEmployeeSession();
        if (stored) {
          const roles: string[] = stored.roles ?? [];
          if (!roles.includes("designer") && !roles.includes("admin") && !roles.includes("owner")) {
            router.push("/employee-dashboard"); return;
          }
          empInfo = { id: stored.id, name: stored.name ?? "", email: stored.email ?? "" };
        }

        // 2. Fall back to DB lookup
        if (!empInfo) {
          const { data: emp } = await supabase
            .from("employees")
            .select("id,name,email,roles,is_active")
            .eq("auth_uid", session.user.id)
            .single();
          if (!emp || !emp.is_active) { router.push("/login"); return; }
          const roles: string[] = emp.roles ?? [];
          if (!roles.includes("designer") && !roles.includes("admin") && !roles.includes("owner")) {
            router.push("/employee-dashboard"); return;
          }
          empInfo = { id: emp.id, name: emp.name ?? "", email: emp.email ?? "" };
        }

        if (!empInfo) return;
        setDesigner(empInfo);

        const res = await fetch("/api/employee/my-projects", {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (res.ok && active) {
          const { projects: list } = await res.json();
          setProjects(list ?? []);
          if (list?.length) setExpandedPhases(new Set([list[0]?.phases?.[0]?.id].filter(Boolean)));
        }
      } catch (err) {
        console.error("Designer init error:", err);
      } finally {
        setLoading(false);
      }
    }

    init();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === "SIGNED_OUT") { clearEmployeeSession(); router.push("/login"); }
      else if (event === "TOKEN_REFRESHED" && s) { tokenRef.current = s.access_token; }
    });

    return () => { active = false; subscription.unsubscribe(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Actions ───────────────────────────────────────────────────────────────

  const logout = async () => {
    clearEmployeeSession();
    void fetch("/api/auth/logout", { method: "POST" });
    await supabase.auth.signOut();
    router.push("/login");
  };

  const openProject = (p: Project) => {
    // Show slide-over instantly with task data already in state
    setSelected(p);
    setActiveTab("brief");
    setCommentTask(null);
    setCommentText("");
    setExpandedPhases(new Set(p.phases.map(ph => ph.id)));

    // Lazy-load attachments + comments in the background
    setDetailLoading(true);
    (async () => {
      try {
        if (!tokenRef.current) {
          const { data: { session } } = await supabase.auth.getSession();
          tokenRef.current = session?.access_token ?? null;
        }
        const res = await fetch(`/api/projects/${p.id}`, {
          headers: { Authorization: `Bearer ${tokenRef.current}` },
        });
        if (!res.ok) return;
        const { project: detail } = await res.json();
        if (!detail?.phases) return;

        // Merge attachments + comments into local state without touching task statuses
        setSelected(prev => {
          if (!prev || prev.id !== p.id) return prev;
          const enriched: Project = {
            ...prev,
            phases: prev.phases.map(ph => {
              const apiPhase = detail.phases.find((ap: any) => ap.id === ph.id);
              if (!apiPhase) return ph;
              return {
                ...ph,
                tasks: ph.tasks.map(t => {
                  const apiTask = apiPhase.tasks?.find((at: any) => at.id === t.id);
                  if (!apiTask) return t;
                  return {
                    ...t,
                    attachments: (apiTask.attachments ?? []).map((a: any) => ({
                      url: a.url, name: a.name ?? "",
                    })),
                    comments: (apiTask.comments ?? []).map((c: any) => ({
                      text: c.text, author: c.authorName ?? "", at: c.createdAt ?? "",
                    })),
                  };
                }),
              };
            }),
          };
          setProjects(ps => ps.map(pr => pr.id === enriched.id ? enriched : pr));
          return enriched;
        });
      } catch (e) { console.error(e); }
      finally { setDetailLoading(false); }
    })();
  };

  const updateTaskStatus = (phaseIdx: number, taskIdx: number, status: Task["status"]) => {
    if (!selected) return;
    const task = selected.phases[phaseIdx]?.tasks[taskIdx];
    if (!task || task.status === status) return;

    // Optimistic update — instant UI, no waiting
    const prevStatus = task.status;
    patch(phaseIdx, taskIdx, { status });
    setTaskUpdating(task.id);

    // Fire API in background to sync admin dashboard + recalculate progress
    (async () => {
      try {
        // Refresh token only if cache is empty
        if (!tokenRef.current) {
          const { data: { session } } = await supabase.auth.getSession();
          tokenRef.current = session?.access_token ?? null;
        }
        const res = await fetch(`/api/projects/${selected.id}/task`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokenRef.current}`,
          },
          body: JSON.stringify({ task_id: task.id, updates: { status } }),
        });
        if (!res.ok) {
          console.error("Task update failed:", await res.text());
          patch(phaseIdx, taskIdx, { status: prevStatus }); // revert on error
        }
      } catch (e) {
        console.error(e);
        patch(phaseIdx, taskIdx, { status: prevStatus }); // revert on error
      } finally {
        setTaskUpdating(null);
      }
    })();
  };

  const addComment = async (phaseId: string, taskId: string) => {
    if (!commentText.trim() || !designer || !selected) return;
    setSavingComment(true);
    const text = commentText.trim();
    try {
      // Use the admin API so RLS doesn't block the insert
      if (!tokenRef.current) {
        const { data: { session } } = await supabase.auth.getSession();
        tokenRef.current = session?.access_token ?? null;
      }
      const res = await fetch(`/api/projects/${selected.id}/comment`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenRef.current}` },
        body: JSON.stringify({ task_id: taskId, text, author_id: designer.id, author_name: designer.name }),
      });
      if (!res.ok) { console.error("Comment save failed:", await res.text()); return; }

      // Update local state only after confirmed save
      const newComment: Comment = { text, author: designer.name, at: new Date().toISOString() };
      setSelected(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          phases: prev.phases.map(ph => ph.id !== phaseId ? ph : {
            ...ph,
            tasks: ph.tasks.map(t => t.id !== taskId ? t : {
              ...t, comments: [...(t.comments ?? []), newComment],
            }),
          }),
        };
      });
      setCommentText(""); setCommentTask(null);
    } catch (e) { console.error(e); }
    finally { setSavingComment(false); }
  };

  const uploadFile = async (e: React.ChangeEvent<HTMLInputElement>, phaseIdx: number, taskIdx: number) => {
    const file = e.target.files?.[0];
    if (!file || !designer || !selected) return;
    const task = selected.phases[phaseIdx]?.tasks[taskIdx];
    if (!task) return;
    const category = "Other";
    setUploadingTask(task.id);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: form });
      const { url, error: upErr } = await res.json();
      if (upErr || !url) throw new Error(upErr ?? "Upload failed");

      const displayName = `[${category}] ${file.name}`;

      // Use the admin API so RLS doesn't block the insert
      if (!tokenRef.current) {
        const { data: { session } } = await supabase.auth.getSession();
        tokenRef.current = session?.access_token ?? null;
      }
      const attRes = await fetch(`/api/projects/${selected.id}/attachment`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenRef.current}` },
        body: JSON.stringify({ task_id: task.id, name: displayName, url, uploaded_by: designer.name }),
      });
      if (!attRes.ok) throw new Error("Attachment save failed");

      patch(phaseIdx, taskIdx, {
        attachments: [...(task.attachments ?? []), { url, name: displayName, category }],
      });
    } catch (err) { console.error("Upload failed:", err); }
    finally { setUploadingTask(null); e.target.value = ""; }
  };

  // Patch a task in selected + projects state
  function patch(phaseIdx: number, taskIdx: number, updates: Partial<Task>) {
    setSelected(prev => {
      if (!prev) return prev;
      const next = {
        ...prev,
        phases: prev.phases.map((ph, pi) => pi !== phaseIdx ? ph : {
          ...ph,
          tasks: ph.tasks.map((t, ti) => ti !== taskIdx ? t : { ...t, ...updates }),
        }),
      };
      setProjects(ps => ps.map(p => p.id === next.id ? next : p));
      return next;
    });
  }

  // ── Stats ─────────────────────────────────────────────────────────────────

  const allTasks = projects.flatMap(p =>
    p.phases.filter(ph => isDesignPhase(ph.name)).flatMap(ph => ph.tasks)
  );
  const stats = {
    projects:   projects.length,
    inProgress: projects.filter(p => p.status === "in_progress").length,
    pending:    allTasks.filter(t => t.status === "pending").length,
    completed:  allTasks.filter(t => t.status === "completed").length,
  };

  // ── Loading ───────────────────────────────────────────────────────────────

  if (loading) return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50">
      <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
    </div>
  );
  if (!designer) return null;

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-[#F7F8FA]">

      {/* ── Header ── */}
      <header className="bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white font-bold text-sm select-none">
            {designer.name.charAt(0).toUpperCase()}
          </div>
          <div>
            <p className="font-semibold text-gray-900 text-sm leading-tight">{designer.name}</p>
            <span className="text-[10px] font-bold text-emerald-600 tracking-widest uppercase">Designer</span>
          </div>
        </div>
        <button onClick={logout} className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-gray-700 transition-colors">
          <LogOut className="h-3.5 w-3.5" /> Sign Out
        </button>
      </header>

      <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">

        {/* ── Stats ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "My Projects",  value: stats.projects,   icon: <Briefcase className="h-5 w-5" />,   color: "text-indigo-600", bg: "bg-indigo-50" },
            { label: "In Progress",  value: stats.inProgress, icon: <TrendingUp className="h-5 w-5" />,  color: "text-blue-600",   bg: "bg-blue-50" },
            { label: "Pending Tasks",value: stats.pending,    icon: <Clock      className="h-5 w-5" />,  color: "text-amber-600",  bg: "bg-amber-50" },
            { label: "Completed",    value: stats.completed,  icon: <CheckCircle className="h-5 w-5" />, color: "text-green-600",  bg: "bg-green-50" },
          ].map(s => (
            <div key={s.label} className="bg-white rounded-2xl border border-gray-100 p-4 flex items-center gap-4">
              <div className={`${s.bg} ${s.color} rounded-xl p-2.5`}>{s.icon}</div>
              <div>
                <p className="text-2xl font-bold text-gray-900">{s.value}</p>
                <p className="text-xs text-gray-500">{s.label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* ── Project List ── */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-gray-900">My Projects ({projects.length})</h2>
          </div>

          {projects.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-100 py-20 flex flex-col items-center gap-3">
              <div className="bg-gray-100 rounded-full p-4">
                <FolderOpen className="h-8 w-8 text-gray-400" />
              </div>
              <p className="text-sm font-medium text-gray-500">No projects assigned yet</p>
              <p className="text-xs text-gray-400">Projects assigned to you by admin will appear here</p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {projects.map(project => {
                const designPhases = project.phases.filter(ph => isDesignPhase(ph.name));
                const pct = progress(designPhases);
                const dl  = deadlineBadge(project.expected_end_date);
                const allTaskCount = designPhases.flatMap(p => p.tasks).length;
                const doneCount    = designPhases.flatMap(p => p.tasks).filter(t => t.status === "completed").length;
                return (
                  <button
                    key={project.id}
                    onClick={() => openProject(project)}
                    className="bg-white rounded-2xl border border-gray-100 p-5 text-left hover:border-emerald-300 hover:shadow-md transition-all group"
                  >
                    {/* Top row */}
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div className="min-w-0">
                        <p className="font-bold text-gray-900 text-sm truncate group-hover:text-emerald-700 transition-colors">
                          {project.name}
                        </p>
                        <p className="text-xs text-gray-400 mt-0.5 truncate">{project.clientName || "—"}</p>
                      </div>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full capitalize shrink-0 border ${STATUS_STYLE[project.status] ?? "bg-gray-100 text-gray-600 border-gray-200"}`}>
                        {project.status.replace("_", " ")}
                      </span>
                    </div>

                    {/* Progress bar */}
                    <div className="mb-3">
                      <div className="flex items-center justify-between text-[10px] text-gray-400 mb-1">
                        <span>{doneCount}/{allTaskCount} tasks</span>
                        <span className="font-bold text-emerald-600">{pct}%</span>
                      </div>
                      <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${pct}%`,
                            background: pct === 100 ? "#22c55e" : pct > 50 ? "#10b981" : "#6ee7b7",
                          }}
                        />
                      </div>
                    </div>

                    {/* Bottom row */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        {project.healthStatus && (
                          <span className={`h-2 w-2 rounded-full ${HEALTH_DOT[project.healthStatus] ?? "bg-gray-400"}`} />
                        )}
                        {project.expected_end_date && (
                          <span className="text-[10px] text-gray-400 flex items-center gap-1">
                            <Calendar className="h-2.5 w-2.5" />{fmt(project.expected_end_date)}
                          </span>
                        )}
                      </div>
                      {dl && (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${dl.cls}`}>
                          {dl.label}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── Project Detail Panel (Slide-over) ── */}
      {selected && (
        <div className="fixed inset-0 z-50 flex">
          {/* Backdrop */}
          <div className="flex-1 bg-black/40" onClick={() => setSelected(null)} />

          {/* Panel */}
          <div className="w-full max-w-2xl bg-white flex flex-col shadow-2xl overflow-hidden">

            {/* Panel Header */}
            <div className="bg-gradient-to-r from-emerald-600 to-teal-600 px-6 py-4 shrink-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-white font-bold text-base truncate">{selected.name}</h2>
                  <p className="text-emerald-100 text-xs mt-0.5">Client: {selected.clientName || "—"}</p>
                </div>
                <button onClick={() => setSelected(null)} className="text-white/70 hover:text-white mt-0.5">
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Project meta */}
              <div className="flex items-center gap-3 mt-3 flex-wrap">
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/20 text-white capitalize`}>
                  {selected.status.replace("_", " ")}
                </span>
                {selected.expected_end_date && (
                  <span className="text-[11px] text-emerald-100 flex items-center gap-1">
                    <Calendar className="h-3 w-3" /> Deadline: {fmt(selected.expected_end_date)}
                  </span>
                )}
                {selected.totalBudget ? (
                  <span className="text-[11px] text-emerald-100">{fmtAmount(selected.totalBudget)}</span>
                ) : null}
              </div>

              {/* Progress in header */}
              <div className="mt-3">
                <div className="flex items-center justify-between text-[10px] text-emerald-100 mb-1">
                  <span>Overall Progress</span>
                  <span className="font-bold">{progress(selected.phases.filter(ph => isDesignPhase(ph.name)))}%</span>
                </div>
                <div className="h-1.5 bg-white/20 rounded-full overflow-hidden">
                  <div className="h-full bg-white rounded-full transition-all" style={{ width: `${progress(selected.phases.filter(ph => isDesignPhase(ph.name)))}%` }} />
                </div>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-gray-100 shrink-0 overflow-x-auto">
              {(["brief", "tasks", "uploads", "comments"] as const).map(tab => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`flex-1 py-3 text-xs font-semibold whitespace-nowrap px-2 transition-colors ${
                    activeTab === tab
                      ? "text-emerald-600 border-b-2 border-emerald-600 bg-emerald-50/50"
                      : "text-gray-500 hover:text-gray-700"
                  }`}
                >
                  {tab === "brief" ? "Project Brief" : tab === "tasks" ? "Tasks" : tab === "uploads" ? "Files" : "Notes"}
                </button>
              ))}
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto">

              {/* ── PROJECT BRIEF TAB ── */}
              {activeTab === "brief" && (
                <div className="p-5 space-y-5">

                  {/* Client Details */}
                  <div className="bg-gray-50 rounded-xl p-4 space-y-3">
                    <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider">Client Details</h3>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <p className="text-[10px] text-gray-400 mb-0.5">Name</p>
                        <p className="text-sm font-semibold text-gray-800">{selected.clientName || "—"}</p>
                      </div>
                      {selected.clientPhone && (
                        <div>
                          <p className="text-[10px] text-gray-400 mb-0.5">Phone</p>
                          <a href={`tel:${selected.clientPhone}`} className="text-sm font-medium text-emerald-600">{selected.clientPhone}</a>
                        </div>
                      )}
                      {selected.clientEmail && (
                        <div>
                          <p className="text-[10px] text-gray-400 mb-0.5">Email</p>
                          <a href={`mailto:${selected.clientEmail}`} className="text-sm font-medium text-emerald-600 break-all">{selected.clientEmail}</a>
                        </div>
                      )}
                      {selected.clientCity && (
                        <div>
                          <p className="text-[10px] text-gray-400 mb-0.5">City</p>
                          <p className="text-sm font-medium text-gray-700">{selected.clientCity}</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Project Details */}
                  <div className="bg-gray-50 rounded-xl p-4 space-y-3">
                    <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider">Project Details</h3>
                    <div className="grid grid-cols-2 gap-3">
                      {selected.projectType && (
                        <div>
                          <p className="text-[10px] text-gray-400 mb-0.5">Project Type</p>
                          <p className="text-sm font-medium text-gray-800">{selected.projectType}</p>
                        </div>
                      )}
                      {selected.carpetArea && (
                        <div>
                          <p className="text-[10px] text-gray-400 mb-0.5">Carpet Area</p>
                          <p className="text-sm font-medium text-gray-800">{selected.carpetArea} sq ft</p>
                        </div>
                      )}
                      {selected.stylePreference && (
                        <div>
                          <p className="text-[10px] text-gray-400 mb-0.5">Style Preference</p>
                          <p className="text-sm font-medium text-gray-800">{selected.stylePreference}</p>
                        </div>
                      )}
                      {selected.totalBudget ? (
                        <div>
                          <p className="text-[10px] text-gray-400 mb-0.5">Contract Value</p>
                          <p className="text-sm font-semibold text-gray-800">{fmtAmount(selected.totalBudget)}</p>
                        </div>
                      ) : null}
                      {selected.startDate && (
                        <div>
                          <p className="text-[10px] text-gray-400 mb-0.5">Start Date</p>
                          <p className="text-sm font-medium text-gray-700">{fmt(selected.startDate)}</p>
                        </div>
                      )}
                      {selected.expected_end_date && (
                        <div>
                          <p className="text-[10px] text-gray-400 mb-0.5">Deadline</p>
                          <p className="text-sm font-medium text-gray-700">{fmt(selected.expected_end_date)}</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Rooms */}
                  {selected.rooms && Object.keys(selected.rooms).length > 0 && (
                    <div className="bg-gray-50 rounded-xl p-4 space-y-3">
                      <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider">Room Requirements</h3>
                      <div className="grid grid-cols-3 gap-2">
                        {Object.entries(selected.rooms).map(([key, val]) => (
                          <div key={key} className="bg-white rounded-lg p-2.5 text-center border border-gray-100">
                            <p className="text-lg font-bold text-emerald-600">{val}</p>
                            <p className="text-[10px] text-gray-500 capitalize">{key.replace("_", " ")}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Description */}
                  {selected.description && (
                    <div className="bg-gray-50 rounded-xl p-4">
                      <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Description</h3>
                      <p className="text-sm text-gray-700 leading-relaxed">{selected.description}</p>
                    </div>
                  )}

                  {/* Special Requirements */}
                  {selected.specialRequirements && (
                    <div className="bg-amber-50 border border-amber-100 rounded-xl p-4">
                      <h3 className="text-xs font-bold text-amber-700 uppercase tracking-wider mb-2">Special Requirements</h3>
                      <p className="text-sm text-amber-800 leading-relaxed">{selected.specialRequirements}</p>
                    </div>
                  )}

                  {/* Empty state */}
                  {!selected.clientPhone && !selected.clientEmail && !selected.projectType &&
                   !selected.carpetArea && !selected.rooms && !selected.specialRequirements && !selected.description && (
                    <div className="text-center py-12 text-gray-400">
                      <FileText className="h-8 w-8 mx-auto mb-2 opacity-40" />
                      <p className="text-sm">No brief details available</p>
                      <p className="text-xs text-gray-400 mt-1">Ask admin to fill in project details</p>
                    </div>
                  )}
                </div>
              )}

              {/* ── TASKS TAB ── */}
              {activeTab === "tasks" && (
                <div className="p-5 space-y-4">
                  {(() => {
                    const designPhases = selected.phases
                      .map((ph, idx) => ({ ...ph, _origIdx: idx }))
                      .filter(ph => isDesignPhase(ph.name));
                    if (designPhases.length === 0) return (
                      <div className="text-center py-12 text-gray-400">
                        <Briefcase className="h-8 w-8 mx-auto mb-2 opacity-40" />
                        <p className="text-sm">No design phases found</p>
                      </div>
                    );
                    return designPhases.map((phase) => {
                      const phaseIdx = phase._origIdx;
                      const isOpen = expandedPhases.has(phase.id);
                      const done   = phase.tasks.filter(t => t.status === "completed").length;
                      return (
                        <div key={phase.id} className="border border-gray-100 rounded-xl overflow-hidden">
                          {/* Phase header */}
                          <button
                            onClick={() => setExpandedPhases(prev => {
                              const next = new Set(prev);
                              isOpen ? next.delete(phase.id) : next.add(phase.id);
                              return next;
                            })}
                            className="w-full flex items-center justify-between px-4 py-3 bg-gray-50 hover:bg-gray-100 transition-colors"
                          >
                            <div className="flex items-center gap-2">
                              {isOpen ? <ChevronDown className="h-3.5 w-3.5 text-gray-400" /> : <ChevronRight className="h-3.5 w-3.5 text-gray-400" />}
                              <span className="text-xs font-bold text-gray-700 uppercase tracking-wide">{phase.name}</span>
                            </div>
                            <span className="text-[10px] text-gray-400">{done}/{phase.tasks.length} done</span>
                          </button>

                          {/* Tasks */}
                          {isOpen && (
                            <div className="divide-y divide-gray-50">
                              {phase.tasks.length === 0 ? (
                                <p className="text-xs text-gray-400 italic px-4 py-3">No tasks</p>
                              ) : (
                                phase.tasks.map((task, taskIdx) => (
                                  <div key={task.id} className="px-4 py-3">
                                    <div className="flex items-center justify-between gap-3">
                                      {/* Task name + due date */}
                                      <div className="min-w-0">
                                        <p className="text-sm font-medium text-gray-800">{task.title}</p>
                                        {task.dueDate && (
                                          <p className="text-[11px] text-gray-400 mt-0.5 flex items-center gap-1">
                                            <Calendar className="h-3 w-3" /> {fmt(task.dueDate)}
                                          </p>
                                        )}
                                      </div>

                                      {/* Status dropdown */}
                                      <div className="shrink-0">
                                        {taskUpdating === task.id ? (
                                          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                                        ) : (
                                          <select
                                            value={task.status}
                                            onChange={e => updateTaskStatus(phaseIdx, taskIdx, e.target.value as Task["status"])}
                                            className={`text-[11px] font-bold px-2.5 py-1 rounded-full cursor-pointer border-0 outline-none ${TASK_STYLE[task.status]}`}
                                          >
                                            <option value="pending">Pending</option>
                                            <option value="in_progress">Submitted</option>
                                            <option value="completed">Approved</option>
                                          </select>
                                        )}
                                      </div>
                                    </div>

                                    {/* Attachment count */}
                                    {(task.attachments?.length ?? 0) > 0 && (
                                      <div className="mt-1.5 flex items-center gap-1 text-[11px] text-emerald-600">
                                        <Paperclip className="h-3 w-3" />
                                        {task.attachments!.length} file{task.attachments!.length > 1 ? "s" : ""} uploaded
                                      </div>
                                    )}

                                    {/* Action row */}
                                    <div className="mt-2.5 flex items-center gap-3 flex-wrap">
                                      {/* Upload */}
                                      <div className="flex items-center gap-1.5">
                                        <label className={`flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                                          uploadingTask === task.id
                                            ? "bg-gray-100 text-gray-400"
                                            : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                        }`}>
                                          {uploadingTask === task.id
                                            ? <Loader2 className="h-3 w-3 animate-spin" />
                                            : <Upload className="h-3 w-3" />
                                          }
                                          Upload
                                          <input
                                            type="file"
                                            className="hidden"
                                            accept="image/*,.pdf,.dwg,.dxf,.skp,.zip"
                                            onChange={e => uploadFile(e, phaseIdx, taskIdx)}
                                            disabled={!!uploadingTask}
                                          />
                                        </label>
                                      </div>

                                      {/* Comment toggle */}
                                      <button
                                        onClick={() => setCommentTask(commentTask === task.id ? null : task.id)}
                                        className="flex items-center gap-1 text-[11px] text-gray-400 hover:text-gray-700 transition-colors"
                                      >
                                        <MessageSquare className="h-3 w-3" />
                                        Note {task.comments?.length ? `(${task.comments.length})` : ""}
                                      </button>
                                    </div>

                                    {/* Comment input */}
                                    {commentTask === task.id && (
                                      <div className="mt-2 flex gap-2">
                                        <Textarea
                                          value={commentText}
                                          onChange={e => setCommentText(e.target.value)}
                                          placeholder="Add a note for the team..."
                                          className="text-xs min-h-[52px] flex-1 resize-none"
                                        />
                                        <div className="flex flex-col gap-1">
                                          <button
                                            onClick={() => addComment(phase.id, task.id)}
                                            disabled={savingComment || !commentText.trim()}
                                            className="h-7 w-7 flex items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40"
                                          >
                                            <Send className="h-3 w-3" />
                                          </button>
                                          <button
                                            onClick={() => { setCommentTask(null); setCommentText(""); }}
                                            className="h-7 w-7 flex items-center justify-center rounded-lg bg-gray-100 text-gray-500 hover:bg-gray-200"
                                          >
                                            <X className="h-3 w-3" />
                                          </button>
                                        </div>
                                      </div>
                                    )}

                                    {/* Recent comments preview */}
                                    {commentTask !== task.id && (task.comments?.length ?? 0) > 0 && (
                                      <div className="mt-2 space-y-1">
                                        {task.comments!.slice(-2).map((c, ci) => (
                                          <div key={ci} className="bg-gray-50 rounded-lg px-2.5 py-1.5 text-[11px]">
                                            <span className="font-semibold text-gray-600">{c.author}: </span>
                                            <span className="text-gray-500">{c.text}</span>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                ))
                              )}
                            </div>
                          )}
                        </div>
                      );
                    });
                  })()}
                </div>
              )}

              {/* ── UPLOADS TAB ── */}
              {activeTab === "uploads" && (
                <div className="p-5">
                  {detailLoading && (
                    <div className="flex items-center gap-2 text-xs text-gray-400 mb-3">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading files…
                    </div>
                  )}
                  {(() => {
                    const allFiles = selected.phases
                      .filter(ph => isDesignPhase(ph.name))
                      .flatMap(ph =>
                        ph.tasks.flatMap(t =>
                          (t.attachments ?? []).map(a => ({ ...a, taskTitle: t.title }))
                        )
                      );

                    // Group by category
                    const grouped: Record<string, typeof allFiles> = {};
                    allFiles.forEach(f => {
                      const cat = f.category || (f.name.match(/^\[(.+?)\]/) ? f.name.match(/^\[(.+?)\]/)![1] : "Other");
                      if (!grouped[cat]) grouped[cat] = [];
                      grouped[cat].push(f);
                    });

                    if (!allFiles.length) return (
                      <div className="text-center py-16 text-gray-400">
                        <ImageIcon className="h-10 w-10 mx-auto mb-3 opacity-40" />
                        <p className="text-sm font-medium">No files uploaded yet</p>
                        <p className="text-xs mt-1">Upload designs from the Tasks tab</p>
                      </div>
                    );

                    return (
                      <div className="space-y-5">
                        {Object.entries(grouped).map(([cat, files]) => (
                          <div key={cat}>
                            <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                              {cat === "Layout"    && <LayoutTemplate className="h-3.5 w-3.5" />}
                              {cat === "2D Plan"   && <FileText className="h-3.5 w-3.5" />}
                              {cat === "3D Render" && <Box className="h-3.5 w-3.5" />}
                              {cat} ({files.length})
                            </h3>
                            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                              {files.map((f, i) => {
                                const isImg = /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(f.name);
                                return isImg ? (
                                  <a key={i} href={f.url} target="_blank" rel="noreferrer" title={f.name} className="group relative aspect-square rounded-xl overflow-hidden border border-gray-200">
                                    <img src={f.url} alt={f.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors flex items-center justify-center">
                                      <Eye className="h-5 w-5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                                    </div>
                                  </a>
                                ) : (
                                  <a
                                    key={i} href={f.url} target="_blank" rel="noreferrer"
                                    className="aspect-square flex flex-col items-center justify-center rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 transition-colors p-2"
                                    title={f.name}
                                  >
                                    <Paperclip className="h-5 w-5 text-gray-400 mb-1" />
                                    <p className="text-[9px] text-gray-400 text-center line-clamp-2 leading-tight">
                                      {f.name.replace(/^\[.+?\]\s*/, "")}
                                    </p>
                                  </a>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* ── COMMENTS TAB ── */}
              {activeTab === "comments" && (
                <div className="p-5 space-y-4">
                  {detailLoading && (
                    <div className="flex items-center gap-2 text-xs text-gray-400">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading comments…
                    </div>
                  )}
                  {(() => {
                    const items = selected.phases.filter(ph => isDesignPhase(ph.name)).flatMap(ph =>
                      ph.tasks.filter(t => (t.comments?.length ?? 0) > 0)
                        .map(t => ({ task: t, phase: ph }))
                    );
                    if (!items.length) return (
                      <div className="text-center py-16 text-gray-400">
                        <MessageSquare className="h-10 w-10 mx-auto mb-3 opacity-40" />
                        <p className="text-sm font-medium">No notes yet</p>
                        <p className="text-xs mt-1">Add notes from the Tasks tab</p>
                      </div>
                    );
                    return items.map(({ task, phase }) => (
                      <div key={task.id} className="bg-gray-50 rounded-xl p-3">
                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1.5">
                          {phase.name} › {task.title}
                        </p>
                        <div className="space-y-1.5">
                          {task.comments!.map((c, ci) => (
                            <div key={ci} className="bg-white rounded-lg px-3 py-2 text-xs shadow-sm">
                              <p className="text-gray-700">{c.text}</p>
                              <p className="text-[10px] text-gray-400 mt-0.5">{c.author} · {fmt(c.at)}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    ));
                  })()}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

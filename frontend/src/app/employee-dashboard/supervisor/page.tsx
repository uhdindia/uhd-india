"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase/client";
import { getEmployeeSession, clearEmployeeSession } from "@/lib/employeeSession";
import {
  Loader2, LogOut, Briefcase, CheckCircle, AlertTriangle, Activity,
  HardHat, Camera, Upload, AlertCircle, MapPin, X, TrendingUp,
  ChevronLeft, ChevronRight, Image as ImageIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";

// ─── Types ────────────────────────────────────────────────────────────────────

interface SupervisorInfo {
  id: string; name: string; email: string; area?: string; tenantId: string;
}

interface Task {
  id: string;
  title: string;
  status: "pending" | "in_progress" | "completed";
  dueDate?: string;
}

interface Phase { id: string; name: string; tasks: Task[]; }

interface Project {
  id: string;
  name: string;
  clientName: string;
  status: string;
  startDate?: string;
  endDate?: string;
  phases: Phase[];
  healthStatus?: string;
  projectProgress?: number;
}

interface FlatTask {
  id: string; title: string; status: Task["status"]; dueDate?: string;
  projectId: string; projectName: string; phaseName: string;
  phaseIdx: number; taskIdx: number;
}

interface ActivityEntry {
  id: string;
  action: string;
  performedByName: string;
  metadata: Record<string, any>;
  timestamp: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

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

const ISSUE_TYPES = [
  "Material not arrived",
  "Labor shortage / No workers",
  "Design clarification needed",
  "Site access issue",
  "Quality concern",
  "Other",
];

const MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const DAY_NAMES   = ["Su","Mo","Tu","We","Th","Fr","Sa"];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmt(d?: string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function toDateKey(iso: string) {
  return iso.slice(0, 10); // "YYYY-MM-DD"
}

function taskProgress(phases: Phase[]) {
  const all = phases.flatMap(p => p.tasks ?? []);
  if (!all.length) return 0;
  return Math.round((all.filter(t => t.status === "completed").length / all.length) * 100);
}

// ─── Calendar Component ───────────────────────────────────────────────────────

function UpdateCalendar({
  activities,
  onSelectDate,
  selectedDate,
}: {
  activities: ActivityEntry[];
  onSelectDate: (date: string) => void;
  selectedDate: string;
}) {
  const today = new Date();
  const [viewYear, setViewYear]   = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());

  // Dates that have site_update entries
  const updateDates = new Set(
    activities
      .filter(a => a.action === "site_update")
      .map(a => toDateKey(a.timestamp))
  );

  const firstDay  = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const todayKey  = toDateKey(today.toISOString());

  const cells: Array<number | null> = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  // pad to complete last row
  while (cells.length % 7 !== 0) cells.push(null);

  const prevMonth = () => {
    if (viewMonth === 0) { setViewYear(y => y - 1); setViewMonth(11); }
    else setViewMonth(m => m - 1);
  };
  const nextMonth = () => {
    if (viewMonth === 11) { setViewYear(y => y + 1); setViewMonth(0); }
    else setViewMonth(m => m + 1);
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
      {/* Month navigation */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
        <button onClick={prevMonth} className="p-1 hover:bg-gray-100 rounded-lg">
          <ChevronLeft className="h-4 w-4 text-gray-500" />
        </button>
        <p className="text-sm font-bold text-gray-900">
          {MONTH_NAMES[viewMonth]} {viewYear}
        </p>
        <button onClick={nextMonth} className="p-1 hover:bg-gray-100 rounded-lg">
          <ChevronRight className="h-4 w-4 text-gray-500" />
        </button>
      </div>

      {/* Day headers */}
      <div className="grid grid-cols-7 border-b border-gray-100">
        {DAY_NAMES.map(d => (
          <div key={d} className="text-center text-[10px] font-bold text-gray-400 py-1.5">{d}</div>
        ))}
      </div>

      {/* Day cells */}
      <div className="grid grid-cols-7">
        {cells.map((day, idx) => {
          if (!day) return <div key={`blank-${idx}`} className="h-10" />;
          const dateKey = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const hasUpdate  = updateDates.has(dateKey);
          const isToday    = dateKey === todayKey;
          const isSelected = dateKey === selectedDate;
          const isFuture   = dateKey > todayKey;

          return (
            <button
              key={dateKey}
              onClick={() => !isFuture && onSelectDate(dateKey)}
              disabled={isFuture}
              className={`
                relative h-10 flex flex-col items-center justify-center text-xs font-medium transition-colors
                ${isFuture ? "text-gray-300 cursor-default" : "cursor-pointer"}
                ${isSelected ? "bg-orange-500 text-white rounded-lg" : ""}
                ${isToday && !isSelected ? "text-orange-600 font-bold" : ""}
                ${!isSelected && !isFuture ? "hover:bg-orange-50" : ""}
              `}
            >
              {day}
              {hasUpdate && !isSelected && (
                <span className="absolute bottom-1 left-1/2 -translate-x-1/2 h-1.5 w-1.5 rounded-full bg-orange-500" />
              )}
              {hasUpdate && isSelected && (
                <span className="absolute bottom-1 left-1/2 -translate-x-1/2 h-1.5 w-1.5 rounded-full bg-white" />
              )}
            </button>
          );
        })}
      </div>

      <div className="px-4 py-2 border-t border-gray-100 flex items-center gap-3 text-[10px] text-gray-400">
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-orange-500 inline-block" /> Update submitted</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-orange-200 inline-block" /> Today</span>
      </div>
    </div>
  );
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function SupervisorDashboard() {
  const router = useRouter();
  const [supervisor, setSupervisor] = useState<SupervisorInfo | null>(null);
  const [loading, setLoading]       = useState(true);
  const [projects, setProjects]     = useState<Project[]>([]);
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [panelTab, setPanelTab]     = useState("update");

  // Activity log per project
  const [activities, setActivities]   = useState<ActivityEntry[]>([]);
  const [actLoading, setActLoading]   = useState(false);

  // Calendar state
  const todayKey = toDateKey(new Date().toISOString());
  const [selectedDate, setSelectedDate] = useState(todayKey);

  // Site Update
  const [siteNote, setSiteNote]       = useState("");
  const [sitePhotos, setSitePhotos]   = useState<Array<{ url: string; name: string }>>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submittingUpdate, setSubmittingUpdate] = useState(false);
  const [updateSuccess, setUpdateSuccess] = useState(false);

  // Progress
  const [progressValue, setProgressValue] = useState(0);
  const [savingProgress, setSavingProgress] = useState(false);
  const [progressSaved, setProgressSaved]   = useState(false);

  // Issues
  const [issueType, setIssueType]     = useState("");
  const [issueDesc, setIssueDesc]     = useState("");
  const [submittingIssue, setSubmittingIssue] = useState(false);
  const [issueSuccess, setIssueSuccess]       = useState(false);

  const tokenRef = useRef<string | null>(null);
  const supabase = getSupabase();

  // ── Auth Init ─────────────────────────────────────────────────────────────

  useEffect(() => {
    let active = true;

    async function init() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) { router.push("/login"); return; }

        tokenRef.current = session.access_token;

        const stored = getEmployeeSession();
        const fromCache = !!stored;
        let empData: any = stored;

        if (!empData) {
          const { data } = await supabase
            .from("employees")
            .select("id,name,email,area,tenant_id,roles,is_active")
            .eq("auth_uid", session.user.id)
            .single();
          empData = data;
        }

        if (!empData || (!fromCache && !empData.is_active)) {
          clearEmployeeSession(); router.push("/login"); return;
        }

        const roles: string[] = empData.roles ?? [];
        if (!roles.includes("site_supervisor") && !roles.includes("admin") && !roles.includes("owner")) {
          router.push("/employee-dashboard"); return;
        }

        setSupervisor({
          id: empData.id, name: empData.name ?? "", email: empData.email ?? "",
          area: empData.area, tenantId: empData.tenant_id ?? empData.tenantId ?? "",
        });

        const projRes = await fetch("/api/employee/my-projects", {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (projRes.ok && active) {
          const { projects: p } = await projRes.json();
          setProjects(p ?? []);
        }
      } catch (err) {
        console.error("Supervisor init error:", err);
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

  // ── Computed ──────────────────────────────────────────────────────────────

  const allTasks: FlatTask[] = projects.flatMap(p =>
    p.phases.flatMap((ph, phaseIdx) =>
      ph.tasks.map((t, taskIdx) => ({
        id: t.id, title: t.title, status: t.status, dueDate: t.dueDate,
        projectId: p.id, projectName: p.name, phaseName: ph.name,
        phaseIdx, taskIdx,
      }))
    )
  );

  const currentDayStr = new Date().toISOString().split("T")[0];
  const todaysTasks = allTasks.filter(t =>
    t.status !== "completed" &&
    (t.status === "in_progress" || (t.dueDate && t.dueDate.startsWith(currentDayStr)))
  );

  // Activities grouped by date key
  const activitiesByDate: Record<string, ActivityEntry[]> = {};
  activities.forEach(a => {
    const key = toDateKey(a.timestamp);
    if (!activitiesByDate[key]) activitiesByDate[key] = [];
    activitiesByDate[key].push(a);
  });

  const selectedDateActivities = (activitiesByDate[selectedDate] ?? [])
    .filter(a => a.action === "site_update");

  // ── Helpers ───────────────────────────────────────────────────────────────

  const getToken = async () => {
    if (!tokenRef.current) {
      const { data: { session } } = await supabase.auth.getSession();
      tokenRef.current = session?.access_token ?? null;
    }
    return tokenRef.current;
  };

  const loadActivities = useCallback(async (projectId: string) => {
    setActLoading(true);
    try {
      const token = tokenRef.current;
      const res = await fetch(`/api/projects/${projectId}/activity`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const { entries } = await res.json();
        setActivities(entries ?? []);
      }
    } catch { /* ignore */ }
    finally { setActLoading(false); }
  }, []);

  const openProject = (project: Project) => {
    setActiveProject(project);
    setPanelTab("update");
    setProgressValue(project.projectProgress ?? taskProgress(project.phases));
    setSiteNote(""); setSitePhotos([]); setUpdateSuccess(false);
    setIssueType(""); setIssueDesc(""); setIssueSuccess(false);
    setProgressSaved(false);
    setSelectedDate(toDateKey(new Date().toISOString()));
    loadActivities(project.id);
  };

  const handleLogout = async () => {
    clearEmployeeSession();
    void fetch("/api/auth/logout", { method: "POST" });
    await getSupabase().auth.signOut();
    router.push("/login");
  };

  const handleAddPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: form });
      const { url, error } = await res.json();
      if (!error && url) setSitePhotos(prev => [...prev, { url, name: file.name }]);
    } catch (err) { console.error(err); }
    finally { setUploadingPhoto(false); e.target.value = ""; }
  };

  const handleSiteUpdate = async () => {
    if (!activeProject || (!siteNote.trim() && sitePhotos.length === 0)) return;
    setSubmittingUpdate(true);
    try {
      const token = await getToken();
      await fetch(`/api/projects/${activeProject.id}/site-update`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          note: siteNote.trim(),
          photo_urls: sitePhotos.map(p => p.url),
          supervisor_name: supervisor?.name ?? "",
        }),
      });
      setUpdateSuccess(true);
      setSiteNote(""); setSitePhotos([]);
      // Reload activities so calendar dot appears immediately
      await loadActivities(activeProject.id);
    } catch (err) { console.error(err); }
    finally { setSubmittingUpdate(false); }
  };

  const handleProgressSave = async () => {
    if (!activeProject) return;
    setSavingProgress(true);
    try {
      const token = await getToken();
      await fetch(`/api/projects/${activeProject.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ project_progress: progressValue }),
      });
      setProjects(prev => prev.map(p =>
        p.id === activeProject.id ? { ...p, projectProgress: progressValue } : p
      ));
      setActiveProject(prev => prev ? { ...prev, projectProgress: progressValue } : prev);
      setProgressSaved(true);
      setTimeout(() => setProgressSaved(false), 2500);
    } catch (err) { console.error(err); }
    finally { setSavingProgress(false); }
  };

  const handleIssueReport = async () => {
    if (!activeProject || !issueType || !issueDesc.trim()) return;
    setSubmittingIssue(true);
    try {
      const token = await getToken();
      await fetch(`/api/projects/${activeProject.id}/site-update`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          issue_type: issueType, description: issueDesc.trim(),
          supervisor_name: supervisor?.name ?? "", is_issue: true,
        }),
      });
      setIssueSuccess(true);
      setIssueType(""); setIssueDesc("");
    } catch (err) { console.error(err); }
    finally { setSubmittingIssue(false); }
  };

  // ── Render ────────────────────────────────────────────────────────────────

  if (loading) return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50">
      <Loader2 className="h-8 w-8 animate-spin text-orange-600" />
    </div>
  );
  if (!supervisor) return null;

  const pendingCount   = allTasks.filter(t => t.status !== "completed").length;
  const completedCount = allTasks.filter(t => t.status === "completed").length;

  return (
    <div className="min-h-screen bg-gray-50">

      {/* ── Header ── */}
      <header className="bg-white border-b border-gray-200 px-4 sm:px-6 py-4 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-full bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center text-white font-bold text-sm shrink-0">
            {supervisor.name.charAt(0).toUpperCase()}
          </div>
          <div>
            <p className="font-semibold text-gray-900 text-sm">{supervisor.name}</p>
            <div className="flex items-center gap-1.5">
              <span className="inline-flex px-1.5 py-0.5 rounded text-[10px] font-bold bg-orange-100 text-orange-700 tracking-wide">
                SITE SUPERVISOR
              </span>
              {supervisor.area && (
                <span className="text-[10px] text-gray-400 flex items-center gap-0.5">
                  <MapPin className="h-2.5 w-2.5" />{supervisor.area}
                </span>
              )}
            </div>
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={handleLogout} className="text-gray-500 gap-1.5">
          <LogOut className="h-4 w-4" /> Sign Out
        </Button>
      </header>

      <div className="max-w-3xl mx-auto px-4 py-5 space-y-6">

        {/* ── 1. Stats Summary ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Assigned Projects", value: projects.length,                                            icon: <Briefcase className="h-4 w-4 text-indigo-500" />,  bg: "bg-indigo-50" },
            { label: "Active Sites",       value: projects.filter(p => p.status === "in_progress").length,    icon: <Activity className="h-4 w-4 text-orange-500" />,   bg: "bg-orange-50" },
            { label: "Pending Updates",    value: pendingCount,   warn: pendingCount > 0,                     icon: <AlertTriangle className="h-4 w-4 text-amber-500" />, bg: "bg-amber-50" },
            { label: "Tasks Done",         value: completedCount,                                             icon: <CheckCircle className="h-4 w-4 text-green-500" />,  bg: "bg-green-50" },
          ].map(s => (
            <div key={s.label} className={`${s.bg} rounded-xl p-3 flex items-center gap-2.5`}>
              {s.icon}
              <div>
                <p className="text-xl font-bold text-gray-900 leading-none">
                  {s.value}
                  {(s as any).warn && s.value > 0 && <span className="text-amber-500 ml-1 text-base">⚠</span>}
                </p>
                <p className="text-[11px] text-gray-500 leading-tight mt-0.5">{s.label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* ── 2. Today's Tasks ── */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <AlertCircle className="h-4 w-4 text-red-500" />
            <h2 className="text-sm font-bold text-gray-900">Today's Tasks</h2>
            {todaysTasks.length > 0 && (
              <span className="px-2 py-0.5 bg-red-100 text-red-700 text-[10px] font-bold rounded-full">
                {todaysTasks.length} pending
              </span>
            )}
          </div>

          {todaysTasks.length === 0 ? (
            <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 flex items-center gap-2 text-green-700 text-sm">
              <CheckCircle className="h-4 w-4 shrink-0" /> All caught up! No urgent tasks today.
            </div>
          ) : (
            <div className="space-y-2">
              {todaysTasks.slice(0, 8).map(t => (
                <div key={t.id} className="bg-white border border-gray-200 rounded-xl px-4 py-3 flex items-center gap-3">
                  <div className="shrink-0 h-5 w-5 rounded-full border-2 border-gray-300 flex items-center justify-center" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">{t.title}</p>
                    <p className="text-[11px] text-gray-400 truncate">{t.projectName} · {t.phaseName}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                      t.status === "in_progress" ? "bg-blue-100 text-blue-700" : "bg-gray-100 text-gray-600"
                    }`}>
                      {t.status === "in_progress" ? "In Progress" : "Pending"}
                    </span>
                    <button
                      onClick={() => { const p = projects.find(pr => pr.id === t.projectId); if (p) openProject(p); }}
                      className="text-[11px] text-orange-600 font-semibold hover:underline"
                    >
                      Open →
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── 3. My Site Projects ── */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <HardHat className="h-4 w-4 text-orange-500" />
            <h2 className="text-sm font-bold text-gray-900">My Site Projects ({projects.length})</h2>
          </div>

          {projects.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-xl border border-gray-200">
              <Briefcase className="h-8 w-8 text-gray-300 mx-auto mb-2" />
              <p className="text-sm text-gray-500">No projects assigned yet</p>
            </div>
          ) : (
            <div className="space-y-3">
              {projects.map(project => {
                const prog = project.projectProgress ?? taskProgress(project.phases);
                return (
                  <div key={project.id} className="bg-white rounded-xl border border-gray-200 p-4 hover:border-orange-300 hover:shadow-sm transition-all">
                    <div className="flex items-start gap-3">
                      <div className="h-10 w-10 rounded-lg bg-slate-800 flex items-center justify-center text-white font-bold text-sm shrink-0">
                        {project.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-0.5">
                          <p className="font-semibold text-gray-900 text-sm">{project.name}</p>
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full capitalize ${STATUS_PILL[project.status] ?? "bg-gray-100 text-gray-600"}`}>
                            {project.status.replace("_", " ")}
                          </span>
                          {project.healthStatus && (
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full capitalize ${HEALTH_PILL[project.healthStatus] ?? "bg-gray-100 text-gray-600"}`}>
                              {project.healthStatus.replace("_", " ")}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-400 mb-2">
                          {project.clientName || "—"}
                          {project.endDate ? ` · Deadline: ${fmt(project.endDate)}` : ""}
                        </p>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                            <div className="h-full bg-orange-500 rounded-full transition-all" style={{ width: `${prog}%` }} />
                          </div>
                          <span className="text-[11px] font-bold text-gray-500 w-8 text-right">{prog}%</span>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openProject(project)}
                        className="shrink-0 text-xs h-8 border-orange-200 text-orange-700 hover:bg-orange-50"
                      >
                        Open
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── Project Workspace Sheet ── */}
      <Sheet open={!!activeProject} onOpenChange={open => { if (!open) setActiveProject(null); }}>
        <SheetContent side="right" className="w-full sm:max-w-lg flex flex-col p-0 overflow-hidden">
          {activeProject && (
            <>
              <SheetHeader className="px-5 py-4 border-b border-gray-100 shrink-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <SheetTitle className="text-base">{activeProject.name}</SheetTitle>
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full capitalize ${STATUS_PILL[activeProject.status] ?? "bg-gray-100 text-gray-600"}`}>
                    {activeProject.status.replace("_", " ")}
                  </span>
                  {activeProject.healthStatus && (
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full capitalize ${HEALTH_PILL[activeProject.healthStatus] ?? "bg-gray-100 text-gray-600"}`}>
                      {activeProject.healthStatus.replace("_", " ")}
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-400 mt-0.5">
                  Client: {activeProject.clientName || "—"}
                  {activeProject.endDate ? ` · Due: ${fmt(activeProject.endDate)}` : ""}
                </p>
              </SheetHeader>

              <Tabs value={panelTab} onValueChange={setPanelTab} className="flex-1 flex flex-col min-h-0">
                <TabsList className="mx-5 mt-3 shrink-0 bg-gray-100 grid grid-cols-3">
                  <TabsTrigger value="update"   className="text-xs">Daily Updates</TabsTrigger>
                  <TabsTrigger value="progress" className="text-xs">Progress</TabsTrigger>
                  <TabsTrigger value="issues"   className="text-xs">Issues</TabsTrigger>
                </TabsList>

                {/* ── Tab 1: Daily Updates (Calendar) ── */}
                <TabsContent value="update" className="flex-1 overflow-y-auto px-5 py-4 space-y-4">

                  {actLoading ? (
                    <div className="flex justify-center py-6">
                      <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
                    </div>
                  ) : (
                    <>
                      {/* Calendar */}
                      <UpdateCalendar
                        activities={activities}
                        selectedDate={selectedDate}
                        onSelectDate={setSelectedDate}
                      />

                      {/* Selected date content */}
                      {selectedDate === todayKey ? (
                        /* ── Today: Show submit form ── */
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <p className="text-sm font-bold text-gray-900">Today's Update</p>
                            <span className="text-[10px] text-gray-400">
                              {new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
                            </span>
                          </div>

                          {/* Existing updates for today */}
                          {selectedDateActivities.length > 0 && (
                            <div className="bg-green-50 border border-green-200 rounded-xl p-3 space-y-3">
                              <p className="text-[11px] font-bold text-green-700 uppercase tracking-wide">
                                {selectedDateActivities.length} update{selectedDateActivities.length > 1 ? "s" : ""} submitted today
                              </p>
                              {selectedDateActivities.map(a => (
                                <DayUpdateCard key={a.id} entry={a} />
                              ))}
                            </div>
                          )}

                          {/* Add new update */}
                          {!updateSuccess ? (
                            <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
                              <p className="text-xs font-semibold text-gray-600">Add Update</p>

                              {/* Photos */}
                              <div className="grid grid-cols-4 gap-2">
                                {sitePhotos.map((photo, i) => (
                                  <div key={i} className="relative group aspect-square">
                                    <img src={photo.url} alt={photo.name} className="h-full w-full object-cover rounded-lg border border-gray-200" />
                                    <button
                                      onClick={() => setSitePhotos(prev => prev.filter((_, idx) => idx !== i))}
                                      className="absolute top-0.5 right-0.5 h-4 w-4 bg-black/60 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                                    >
                                      <X className="h-2.5 w-2.5" />
                                    </button>
                                  </div>
                                ))}
                                <label className="aspect-square border-2 border-dashed border-gray-300 rounded-lg flex flex-col items-center justify-center gap-1 cursor-pointer hover:border-orange-400 hover:bg-orange-50 transition-colors">
                                  {uploadingPhoto
                                    ? <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
                                    : <><Camera className="h-4 w-4 text-gray-400" /><span className="text-[9px] text-gray-400">Photo</span></>
                                  }
                                  <input type="file" accept="image/*,video/*" className="hidden" onChange={handleAddPhoto} disabled={uploadingPhoto} />
                                </label>
                              </div>

                              <Textarea
                                value={siteNote}
                                onChange={e => setSiteNote(e.target.value)}
                                placeholder={"What happened on site today?\n\nExample: Kitchen cabinets installed. Electrical wiring 80% done."}
                                className="text-sm resize-none h-24"
                              />
                              <Button
                                onClick={handleSiteUpdate}
                                disabled={submittingUpdate || (!siteNote.trim() && sitePhotos.length === 0)}
                                className="w-full bg-orange-600 hover:bg-orange-700 text-white text-sm"
                              >
                                {submittingUpdate
                                  ? <Loader2 className="h-4 w-4 animate-spin mr-2" />
                                  : <Upload className="h-4 w-4 mr-2" />
                                }
                                Submit Update
                              </Button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 text-green-700 bg-green-50 border border-green-200 rounded-xl px-4 py-3 text-sm">
                              <CheckCircle className="h-4 w-4 shrink-0" />
                              Update submitted! PM and Admin can see it now.
                            </div>
                          )}
                        </div>
                      ) : (
                        /* ── Past date: Show history ── */
                        <div>
                          <div className="flex items-center justify-between mb-3">
                            <p className="text-sm font-bold text-gray-900">
                              {new Date(selectedDate + "T12:00:00").toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
                            </p>
                            {selectedDateActivities.length > 0 && (
                              <span className="text-[10px] bg-orange-100 text-orange-700 font-bold px-2 py-0.5 rounded-full">
                                {selectedDateActivities.length} update{selectedDateActivities.length > 1 ? "s" : ""}
                              </span>
                            )}
                          </div>

                          {selectedDateActivities.length === 0 ? (
                            <div className="text-center py-8 bg-gray-50 rounded-xl border border-gray-200">
                              <ImageIcon className="h-8 w-8 text-gray-300 mx-auto mb-2" />
                              <p className="text-sm text-gray-400">No update for this day</p>
                            </div>
                          ) : (
                            <div className="space-y-3">
                              {selectedDateActivities.map(a => (
                                <DayUpdateCard key={a.id} entry={a} />
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </TabsContent>

                {/* ── Tab 2: Progress ── */}
                <TabsContent value="progress" className="flex-1 overflow-y-auto px-5 py-4">
                  <p className="text-sm font-bold text-gray-900">Project Progress</p>
                  <p className="text-xs text-gray-400 mt-0.5 mb-6">
                    PM and client see this percentage on their dashboards.
                  </p>

                  <div className="text-center mb-6">
                    <p className="text-5xl font-black text-orange-600">{progressValue}%</p>
                    <p className="text-xs text-gray-400 mt-1">Overall completion</p>
                  </div>

                  <div className="mb-6">
                    <input
                      type="range" min={0} max={100} step={5}
                      value={progressValue}
                      onChange={e => setProgressValue(Number(e.target.value))}
                      className="w-full h-3 rounded-full appearance-none bg-gray-200 accent-orange-600 cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] text-gray-400 mt-1">
                      <span>0%</span><span>50%</span><span>100%</span>
                    </div>
                  </div>

                  {progressSaved ? (
                    <div className="flex items-center gap-2 text-green-700 bg-green-50 border border-green-200 rounded-xl px-4 py-3 text-sm">
                      <CheckCircle className="h-4 w-4 shrink-0" /> Progress saved!
                    </div>
                  ) : (
                    <Button
                      onClick={handleProgressSave}
                      disabled={savingProgress}
                      className="w-full bg-orange-600 hover:bg-orange-700 text-white"
                    >
                      {savingProgress ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <TrendingUp className="h-4 w-4 mr-2" />}
                      Save Progress
                    </Button>
                  )}

                  <div className="mt-6 pt-4 border-t border-gray-100">
                    <p className="text-xs font-semibold text-gray-500 mb-3">Phase Breakdown</p>
                    {activeProject.phases.map(ph => {
                      const tasks = ph.tasks ?? [];
                      const done  = tasks.filter(t => t.status === "completed").length;
                      const pct   = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
                      return (
                        <div key={ph.id} className="mb-2.5">
                          <div className="flex justify-between text-[11px] text-gray-500 mb-0.5">
                            <span>{ph.name}</span><span>{done}/{tasks.length} done</span>
                          </div>
                          <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                            <div className="h-full bg-orange-400 rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </TabsContent>

                {/* ── Tab 3: Issues ── */}
                <TabsContent value="issues" className="flex-1 overflow-y-auto px-5 py-4">
                  <p className="text-sm font-bold text-gray-900">Report a Problem</p>
                  <p className="text-xs text-gray-400 mt-0.5 mb-4">
                    Immediately sent to the Project Manager and Admin.
                  </p>

                  <div className="mb-3">
                    <label className="text-xs font-semibold text-gray-600 mb-1 block">Issue Type</label>
                    <select
                      value={issueType}
                      onChange={e => setIssueType(e.target.value)}
                      className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white outline-none focus:border-orange-400"
                    >
                      <option value="">Select issue type...</option>
                      {ISSUE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>

                  <div className="mb-4">
                    <label className="text-xs font-semibold text-gray-600 mb-1 block">Describe the Problem</label>
                    <Textarea
                      value={issueDesc}
                      onChange={e => setIssueDesc(e.target.value)}
                      placeholder="What happened and what is needed to resolve it..."
                      className="text-sm resize-none h-28"
                    />
                  </div>

                  {issueSuccess ? (
                    <div className="flex items-center gap-2 text-green-700 bg-green-50 border border-green-200 rounded-xl px-4 py-3 text-sm">
                      <CheckCircle className="h-4 w-4 shrink-0" /> Issue reported! PM and Admin have been notified.
                    </div>
                  ) : (
                    <Button
                      onClick={handleIssueReport}
                      disabled={submittingIssue || !issueType || !issueDesc.trim()}
                      className="w-full bg-red-600 hover:bg-red-700 text-white"
                    >
                      {submittingIssue ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <AlertCircle className="h-4 w-4 mr-2" />}
                      Report Issue
                    </Button>
                  )}
                </TabsContent>

              </Tabs>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

// ─── Day Update Card ──────────────────────────────────────────────────────────

function DayUpdateCard({ entry }: { entry: ActivityEntry }) {
  const photos: string[] = entry.metadata?.photo_urls ?? [];
  const note: string     = entry.metadata?.note ?? "";
  const time = new Date(entry.timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-3 space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-semibold text-gray-700">{entry.performedByName || "Supervisor"}</p>
        <p className="text-[10px] text-gray-400">{time}</p>
      </div>
      {photos.length > 0 && (
        <div className="grid grid-cols-3 gap-1.5">
          {photos.map((url, i) => (
            <a key={i} href={url} target="_blank" rel="noreferrer">
              <img src={url} alt="site" className="h-16 w-full object-cover rounded-lg border border-gray-100 hover:opacity-90 transition-opacity" />
            </a>
          ))}
        </div>
      )}
      {note && <p className="text-xs text-gray-600 leading-relaxed">{note}</p>}
    </div>
  );
}

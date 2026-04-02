"use client";

import { useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTenantAuth } from "@/hooks/useTenantAuth";
import { useTeam, type TeamMember } from "@/hooks/useTeam";
import { useLeads, type Lead } from "@/hooks/useLeads";
import { getAuthHeaders } from "@/lib/api/_auth";
import { useToast } from "@/hooks/use-toast";
import {
  Plus,
  Search,
  Edit,
  Trash2,
  KeyRound,
  Eye,
  EyeOff,
  ShieldCheck,
  ShieldOff,
  Check,
  Copy,
  Loader2,
  MapPin,
  Phone,
  Mail,
  Users,
  ChevronRight,
  Briefcase,
} from "lucide-react";

// ─── Static Config ────────────────────────────────────────────────────────────

const ROLE_CONFIG: Record<
  string,
  { icon: string; label: string; pill: string; topBorder: string; avatar: string }
> = {
  owner: {
    icon: "👑",
    label: "OWNER",
    pill: "bg-[#FFF8E8] text-[#A0700A]",
    topBorder: "border-t-[3px] border-[#A0700A]",
    avatar: "from-amber-400 to-orange-500",
  },
  sales: {
    icon: "🎯",
    label: "SALES",
    pill: "bg-[#EEF2FF] text-[#4B56D2]",
    topBorder: "border-t-[3px] border-[#4B56D2]",
    avatar: "from-indigo-400 to-violet-500",
  },
  designer: {
    icon: "✏️",
    label: "DESIGNER",
    pill: "bg-[#EDFBF3] text-[#1A7A47]",
    topBorder: "border-t-[3px] border-[#1A7A47]",
    avatar: "from-emerald-400 to-teal-500",
  },
  site_supervisor: {
    icon: "🏗️",
    label: "SITE SUPERVISOR",
    pill: "bg-[#E8F4FD] text-[#1D6FA4]",
    topBorder: "border-t-[3px] border-[#1D6FA4]",
    avatar: "from-sky-400 to-blue-500",
  },
  accountant: {
    icon: "📊",
    label: "ACCOUNTANT",
    pill: "bg-[#F3F0FF] text-[#6B4FBB]",
    topBorder: "border-t-[3px] border-[#6B4FBB]",
    avatar: "from-violet-400 to-purple-500",
  },
  project_manager: {
    icon: "📋",
    label: "PROJECT MANAGER",
    pill: "bg-[#FDF0F8] text-[#9B2158]",
    topBorder: "border-t-[3px] border-[#9B2158]",
    avatar: "from-pink-400 to-rose-500",
  },
};

const FILTER_TABS = [
  { value: "all", label: "All" },
  { value: "sales", label: "Sales" },
  { value: "designer", label: "Designer" },
  { value: "site_supervisor", label: "Site Supervisor" },
  { value: "accountant", label: "Accountant" },
  { value: "project_manager", label: "Project Manager" },
];

const ROLE_OPTIONS = [
  "sales",
  "designer",
  "site_supervisor",
  "accountant",
  "project_manager",
] as const;

const STAGE_LABEL: Record<string, string> = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  proposal_sent: "Proposal Sent",
  negotiation: "Negotiation",
  won: "Won",
  lost: "Lost",
};

const STAGE_COLOR: Record<string, string> = {
  new: "bg-gray-100 text-gray-600",
  contacted: "bg-blue-50 text-blue-700",
  qualified: "bg-indigo-50 text-indigo-700",
  proposal_sent: "bg-purple-50 text-purple-700",
  negotiation: "bg-amber-50 text-amber-700",
  won: "bg-green-100 text-green-700",
  lost: "bg-red-50 text-red-600",
};

const TEMP_DOT: Record<string, string> = {
  hot: "bg-red-500",
  warm: "bg-amber-400",
  cold: "bg-blue-400",
};

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

function getPrimaryRole(member: TeamMember): string {
  if (member.isOwner) return "owner";
  return member.roles[0] ?? "sales";
}

function formatJoinDate(dateStr: string): string {
  if (!dateStr) return "—";
  try {
    return new Date(dateStr).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "—";
  }
}

// ─── EmployeeCard ─────────────────────────────────────────────────────────────

function EmployeeCard({
  member,
  leadCount,
  onClick,
}: {
  member: TeamMember;
  leadCount: number;
  onClick: () => void;
}) {
  const primaryRole = getPrimaryRole(member);
  const roleConf = ROLE_CONFIG[primaryRole] ?? ROLE_CONFIG.sales;

  return (
    <button
      onClick={onClick}
      className={`group w-full text-left bg-white rounded-[14px] border border-[rgba(0,0,0,0.08)] overflow-hidden hover:border-[rgba(0,0,0,0.18)] hover:shadow-md transition-all duration-200 ${roleConf.topBorder}`}
    >
      {/* Body */}
      <div className="px-4 pt-4 pb-4">
        {/* Top: avatar + name + role + active dot */}
        <div className="flex items-start gap-3 mb-3">
          <div
            className={`h-11 w-11 rounded-full bg-gradient-to-br ${roleConf.avatar} flex items-center justify-center text-white font-bold text-sm shrink-0`}
          >
            {getInitials(member.fullName || "?")}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-[#0A0A0A] text-[14px] leading-tight truncate">
                {member.fullName}
              </h3>
              <span
                className={`inline-block h-2 w-2 rounded-full shrink-0 ${member.isActive ? "bg-emerald-500" : "bg-gray-300"}`}
                title={member.isActive ? "Active" : "Inactive"}
              />
            </div>
            <span
              className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold tracking-wide mt-1 ${roleConf.pill}`}
            >
              {roleConf.icon} {roleConf.label}
            </span>
          </div>
        </div>

        {/* Middle: email, phone, area */}
        <div className="space-y-1 mb-3">
          <p className="text-[12px] text-[#8A8A8A] flex items-center gap-1.5 truncate">
            <Mail className="h-3 w-3 shrink-0" />
            {member.email}
          </p>
          {member.phone && (
            <p className="text-[12px] text-[#8A8A8A] flex items-center gap-1.5">
              <Phone className="h-3 w-3 shrink-0" />
              {member.phone}
            </p>
          )}
          {member.area && (
            <p className="text-[12px] text-[#8A8A8A] flex items-center gap-1.5">
              <MapPin className="h-3 w-3 shrink-0" />
              {member.area}
            </p>
          )}
        </div>

        {/* Bottom: lead count + workload bar + caret */}
        <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-black/[0.05]">
          <div className="flex items-center gap-3">
            <span className="text-[12px] text-[#8A8A8A]">
              <span className="font-semibold text-[#0A0A0A]">{leadCount}</span>{" "}
              lead{leadCount !== 1 ? "s" : ""}
            </span>
            {member.currentWork && (
              <div className="max-w-[120px]">
                <p className="text-[10px] text-gray-400 truncate">{member.currentWork}</p>
                <div className="h-1 bg-gray-100 rounded-full mt-0.5 w-20">
                  <div
                    className="h-1 bg-blue-500 rounded-full"
                    style={{ width: `${Math.min(100, (member.totalWork ?? 0) * 10)}%` }}
                  />
                </div>
              </div>
            )}
          </div>
          <span className="text-[11px] text-[#8A8A8A] flex items-center gap-0.5 group-hover:text-[#0A0A0A] transition-colors">
            View <ChevronRight className="h-3 w-3" />
          </span>
        </div>
      </div>
    </button>
  );
}

// ─── Detail Panel ─────────────────────────────────────────────────────────────

function DetailPanel({
  member,
  leads,
  tenantId,
  onEdit,
  onDelete,
  onToggleActive,
  onClose,
}: {
  member: TeamMember | null;
  leads: Lead[];
  tenantId: string | null;
  onEdit: (m: TeamMember) => void;
  onDelete: (m: TeamMember) => void;
  onToggleActive: (m: TeamMember) => void;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const [tab, setTab] = useState("overview");

  // Access tab state
  const [password, setPassword] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [accessSaving, setAccessSaving] = useState(false);
  const [accessSuccess, setAccessSuccess] = useState(false);
  const [copied, setCopied] = useState(false);

  const memberLeads = useMemo(
    () => (member ? leads.filter((l) => l.assignedTo === member.id) : []),
    [leads, member]
  );

  const handleGrantAccess = async () => {
    if (!member || password.length < 6 || password !== confirmPwd) return;
    setAccessSaving(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/auth/set-employee-password", {
        method: "POST",
        headers,
        body: JSON.stringify({
          tenantId,
          email: member.email,
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setAccessSuccess(true);
      toast({ title: data.created ? "Access granted!" : "Password updated!" });
    } catch (e: unknown) {
      toast({
        title: "Failed",
        description: e instanceof Error ? e.message : "Something went wrong.",
        variant: "destructive",
      });
    } finally {
      setAccessSaving(false);
    }
  };

  const loginUrl =
    typeof window !== "undefined" ? `${window.location.origin}/dashboard` : "/dashboard";

  const copyUrl = () => {
    navigator.clipboard.writeText(loginUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Reset access form when member changes
  const handleOpen = (open: boolean) => {
    if (!open) {
      onClose();
      setPassword("");
      setConfirmPwd("");
      setShowPwd(false);
      setShowConfirmPwd(false);
      setAccessSuccess(false);
      setTab("overview");
    }
  };

  if (!member) return null;

  const primaryRole = getPrimaryRole(member);
  const roleConf = ROLE_CONFIG[primaryRole] ?? ROLE_CONFIG.sales;
  const hasAccess = !!member.userId;

  return (
    <Dialog open={!!member} onOpenChange={handleOpen}>
      <DialogContent className="sm:max-w-md sm:mr-0 sm:ml-auto sm:h-screen sm:rounded-l-2xl sm:rounded-r-none p-0 overflow-hidden flex flex-col">
        {/* Header */}
        <div className={`px-6 pt-6 pb-4 border-b border-black/[0.06] ${roleConf.topBorder}`}>
          <DialogHeader>
            <div className="flex items-center gap-4">
              <div
                className={`h-14 w-14 rounded-full bg-gradient-to-br ${roleConf.avatar} flex items-center justify-center text-white font-bold text-lg shrink-0`}
              >
                {getInitials(member.fullName || "?")}
              </div>
              <div className="flex-1 min-w-0">
                <DialogTitle className="text-[17px] font-bold text-[#0A0A0A] truncate">
                  {member.fullName}
                </DialogTitle>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold tracking-wide mt-1 ${roleConf.pill}`}
                >
                  {roleConf.icon} {roleConf.label}
                </span>
              </div>
              <span
                className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full shrink-0 ${
                  member.isActive
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-gray-100 text-gray-500 border border-gray-200"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${member.isActive ? "bg-emerald-500" : "bg-gray-400"}`}
                />
                {member.isActive ? "Active" : "Inactive"}
              </span>
            </div>
          </DialogHeader>
        </div>

        {/* Tabs */}
        <Tabs value={tab} onValueChange={setTab} className="flex-1 overflow-hidden flex flex-col">
          <TabsList className="mx-6 mt-3 mb-0 grid grid-cols-3 h-9">
            <TabsTrigger value="overview" className="text-xs">Overview</TabsTrigger>
            <TabsTrigger value="leads" className="text-xs">
              Leads
              {memberLeads.length > 0 && (
                <span className="ml-1.5 inline-flex items-center justify-center h-4 min-w-[16px] px-1 rounded-full text-[10px] font-semibold bg-black/10">
                  {memberLeads.length}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="access" className="text-xs">Access</TabsTrigger>
          </TabsList>

          {/* ── Tab 1: Overview ── */}
          <TabsContent value="overview" className="flex-1 overflow-y-auto px-6 py-4 space-y-4 mt-0">
            {/* Contact info */}
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">Contact</p>
              <div className="bg-gray-50 rounded-xl px-4 py-3 space-y-2">
                <div className="flex items-center gap-2 text-sm">
                  <Mail className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                  <span className="text-gray-700 truncate">{member.email}</span>
                </div>
                {member.phone && (
                  <div className="flex items-center gap-2 text-sm">
                    <Phone className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                    <span className="text-gray-700">{member.phone}</span>
                  </div>
                )}
                {member.area && (
                  <div className="flex items-center gap-2 text-sm">
                    <MapPin className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                    <span className="text-gray-700">{member.area}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Details */}
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">Details</p>
              <div className="bg-gray-50 rounded-xl px-4 py-3 space-y-2.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-500">Joined</span>
                  <span className="text-gray-900 font-medium">{formatJoinDate(member.joinedAt)}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-500">Roles</span>
                  <div className="flex flex-wrap gap-1 justify-end max-w-[60%]">
                    {member.roles.map((r) => (
                      <span
                        key={r}
                        className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold ${ROLE_CONFIG[r]?.pill ?? "bg-gray-100 text-gray-600"}`}
                      >
                        {ROLE_CONFIG[r]?.label ?? r}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Workload */}
            {member.currentWork && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">Workload</p>
                <div className="bg-gray-50 rounded-xl px-4 py-3">
                  <div className="flex items-center gap-2 mb-2">
                    <Briefcase className="h-3.5 w-3.5 text-gray-400" />
                    <p className="text-sm text-gray-700">{member.currentWork}</p>
                  </div>
                  <div className="h-1.5 bg-gray-200 rounded-full">
                    <div
                      className="h-1.5 bg-blue-500 rounded-full transition-all"
                      style={{ width: `${Math.min(100, (member.totalWork ?? 0) * 10)}%` }}
                    />
                  </div>
                  {member.totalWork !== undefined && (
                    <p className="text-[11px] text-gray-400 mt-1">{member.totalWork} active task{member.totalWork !== 1 ? "s" : ""}</p>
                  )}
                </div>
              </div>
            )}

            {/* Status toggle */}
            <div className="flex items-center justify-between bg-gray-50 rounded-xl px-4 py-3">
              <div>
                <p className="text-sm font-medium text-gray-900">Active Status</p>
                <p className="text-xs text-gray-400">Toggle to deactivate this employee</p>
              </div>
              <Switch
                checked={member.isActive}
                onCheckedChange={() => onToggleActive(member)}
                disabled={member.isOwner}
              />
            </div>

            {/* Actions */}
            <div className="flex gap-2 pt-1">
              <Button
                variant="outline"
                onClick={() => onEdit(member)}
                className="flex-1 gap-1.5"
              >
                <Edit className="h-3.5 w-3.5" /> Edit
              </Button>
              <Button
                variant="outline"
                onClick={() => onDelete(member)}
                disabled={member.isOwner}
                className="flex-1 gap-1.5 text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200 hover:border-red-300 disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove
              </Button>
            </div>
          </TabsContent>

          {/* ── Tab 2: Leads ── */}
          <TabsContent value="leads" className="flex-1 overflow-y-auto px-6 py-4 mt-0">
            <div className="flex items-center justify-between mb-3">
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
                Assigned Leads
              </p>
              <span className="text-xs text-gray-500">Total: {memberLeads.length}</span>
            </div>

            {memberLeads.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
                <div className="h-12 w-12 rounded-full bg-gray-100 flex items-center justify-center">
                  <Users className="h-6 w-6 text-gray-400" />
                </div>
                <p className="text-sm text-gray-500">No leads assigned yet.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {memberLeads.map((lead) => (
                  <div
                    key={lead.id}
                    className="flex items-center gap-3 bg-gray-50 rounded-xl px-3 py-2.5"
                  >
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${TEMP_DOT[lead.temperature] ?? "bg-gray-300"}`}
                      title={lead.temperature}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{lead.name}</p>
                      <p className="text-xs text-gray-400 truncate">{lead.city || lead.phone || "—"}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {lead.estimatedValue > 0 && (
                        <span className="text-xs text-gray-600 font-medium">
                          ₹{(lead.estimatedValue / 1000).toFixed(0)}k
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold ${STAGE_COLOR[lead.stage] ?? "bg-gray-100 text-gray-600"}`}
                      >
                        {STAGE_LABEL[lead.stage] ?? lead.stage}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          {/* ── Tab 3: Access ── */}
          <TabsContent value="access" className="flex-1 overflow-y-auto px-6 py-4 space-y-4 mt-0">
            {/* Current status */}
            <div className="flex items-center gap-3 bg-gray-50 rounded-xl px-4 py-3">
              <div
                className={`h-9 w-9 rounded-full bg-gradient-to-br ${roleConf.avatar} flex items-center justify-center text-white text-sm font-bold shrink-0`}
              >
                {getInitials(member.fullName || "?")}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-gray-900 truncate">{member.fullName}</p>
                <p className="text-xs text-gray-500 truncate">{member.email}</p>
              </div>
              {hasAccess ? (
                <span className="inline-flex items-center gap-1 text-xs text-green-700 bg-green-50 border border-green-200 px-2 py-0.5 rounded-full shrink-0">
                  <ShieldCheck className="h-3 w-3" /> Active
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs text-gray-500 bg-gray-100 border border-gray-200 px-2 py-0.5 rounded-full shrink-0">
                  <ShieldOff className="h-3 w-3" /> No Access
                </span>
              )}
            </div>

            {!accessSuccess ? (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="detail-pwd">
                    {hasAccess ? "New Password" : "Create Password"}
                  </Label>
                  <div className="relative">
                    <Input
                      id="detail-pwd"
                      type={showPwd ? "text" : "password"}
                      placeholder="Minimum 6 characters"
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pr-10"
                    />
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => setShowPwd((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    >
                      {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="detail-confirm">Confirm Password</Label>
                  <div className="relative">
                    <Input
                      id="detail-confirm"
                      type={showConfirmPwd ? "text" : "password"}
                      placeholder="Re-enter password"
                      autoComplete="new-password"
                      value={confirmPwd}
                      onChange={(e) => setConfirmPwd(e.target.value)}
                      className="pr-10"
                    />
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => setShowConfirmPwd((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    >
                      {showConfirmPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {confirmPwd && password !== confirmPwd && (
                    <p className="text-xs text-red-500">Passwords don&apos;t match.</p>
                  )}
                </div>

                <Button
                  onClick={handleGrantAccess}
                  disabled={accessSaving || password.length < 6 || password !== confirmPwd}
                  className="w-full bg-green-600 hover:bg-green-700 text-white gap-1.5"
                >
                  {accessSaving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-4 w-4" />
                  )}
                  {hasAccess ? "Update Password" : "Grant Access"}
                </Button>
              </>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-col items-center text-center gap-2 py-4">
                  <div className="h-12 w-12 rounded-full bg-green-100 flex items-center justify-center">
                    <Check className="h-6 w-6 text-green-600" />
                  </div>
                  <h3 className="font-semibold text-gray-900">Access Granted!</h3>
                  <p className="text-sm text-gray-500">
                    {member.fullName} can now log in with their email.
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-gray-500">Login URL</p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 bg-gray-100 text-gray-700 text-xs rounded-lg px-3 py-2 truncate font-mono">
                      {loginUrl}
                    </code>
                    <Button variant="outline" size="sm" onClick={copyUrl} className="shrink-0">
                      {copied ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>
                <Button
                  onClick={() => {
                    setAccessSuccess(false);
                    setPassword("");
                    setConfirmPwd("");
                  }}
                  variant="outline"
                  className="w-full"
                >
                  Set Another Password
                </Button>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

// ─── AddEditDrawer ────────────────────────────────────────────────────────────

type FormState = {
  fullName: string;
  email: string;
  phone: string;
  area: string;
  roles: string[];
};

function AddEditDrawer({
  open,
  isEdit,
  member,
  form,
  setForm,
  saving,
  onSave,
  onClose,
}: {
  open: boolean;
  isEdit: boolean;
  member: TeamMember | null;
  form: FormState;
  setForm: React.Dispatch<React.SetStateAction<FormState>>;
  saving: boolean;
  onSave: () => void;
  onClose: () => void;
}) {
  const toggleRole = (role: string) => {
    if (form.roles.includes(role)) {
      if (form.roles.length === 1) return;
      setForm((f) => ({ ...f, roles: f.roles.filter((r) => r !== role) }));
    } else {
      setForm((f) => ({ ...f, roles: [...f.roles, role] }));
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-md sm:mr-0 sm:ml-auto sm:h-screen sm:rounded-l-2xl sm:rounded-r-none p-0 overflow-y-auto">
        <div className="p-6 space-y-5">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">
              {isEdit ? `Edit ${member?.fullName ?? "Member"}` : "Add Team Member"}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="add-name">Full Name *</Label>
            <Input
              id="add-name"
              placeholder="e.g. Priya Sharma"
              value={form.fullName}
              onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="add-email">Email *</Label>
            <Input
              id="add-email"
              type="email"
              placeholder="e.g. priya@example.com"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              disabled={isEdit && !!member?.userId}
            />
            {isEdit && !!member?.userId && (
              <p className="text-xs text-gray-400">Email cannot be changed after login access is granted.</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="add-phone">Phone</Label>
            <Input
              id="add-phone"
              placeholder="e.g. +91 98765 43210"
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="add-area">Area / Territory</Label>
            <Input
              id="add-area"
              placeholder="e.g. Mumbai West"
              value={form.area}
              onChange={(e) => setForm((f) => ({ ...f, area: e.target.value }))}
            />
          </div>

          <div className="space-y-2">
            <Label>
              Roles *{" "}
              <span className="text-xs text-gray-400 font-normal">(select at least one)</span>
            </Label>
            <div className="space-y-2">
              {ROLE_OPTIONS.map((role) => {
                const conf = ROLE_CONFIG[role];
                const selected = form.roles.includes(role);
                return (
                  <button
                    key={role}
                    type="button"
                    onClick={() => toggleRole(role)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg border text-sm transition-colors ${
                      selected
                        ? "border-gray-900 bg-gray-900 text-white"
                        : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span>{conf.icon}</span>
                      {conf.label}
                    </span>
                    {selected && <Check className="h-4 w-4" />}
                  </button>
                );
              })}
            </div>
          </div>

          {!isEdit && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 flex items-center gap-1.5">
              <KeyRound className="h-3 w-3 shrink-0" />
              After adding, click the employee card and go to the Access tab to grant login.
            </p>
          )}

          <div className="flex gap-2 pt-2">
            <Button variant="outline" onClick={onClose} className="flex-1">
              Cancel
            </Button>
            <Button
              onClick={onSave}
              disabled={saving || !form.fullName || !form.email || form.roles.length === 0}
              className="flex-1 bg-gray-900 text-white hover:bg-gray-800"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin mr-1" />}
              {isEdit ? "Save Changes" : "Add Employee"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── DeleteDialog ─────────────────────────────────────────────────────────────

function DeleteDialog({
  member,
  saving,
  onDelete,
  onClose,
}: {
  member: TeamMember | null;
  saving: boolean;
  onDelete: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog open={!!member} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-gray-900">Remove {member?.fullName}?</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-gray-500 mt-1">
          This will deactivate their account and remove them from the active team. This cannot be undone.
        </p>
        <div className="flex gap-2 mt-4">
          <Button variant="outline" onClick={onClose} className="flex-1">
            Cancel
          </Button>
          <Button
            onClick={onDelete}
            disabled={saving}
            className="flex-1 bg-red-600 hover:bg-red-700 text-white"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin mr-1" />}
            Remove
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function EmployeesPage() {
  const { tenant } = useTenantAuth();
  const { toast } = useToast();
  const tenantId = tenant?.id ?? null;

  const { members, loading, addMember, updateMember, removeMember } = useTeam(tenantId);
  const { leads } = useLeads(tenantId);

  // Filter & search
  const [roleFilter, setRoleFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Detail panel
  const [detailMember, setDetailMember] = useState<TeamMember | null>(null);

  // Add / Edit
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editMember, setEditMember] = useState<TeamMember | null>(null);
  const [form, setForm] = useState<FormState>({
    fullName: "",
    email: "",
    phone: "",
    area: "",
    roles: ["sales"],
  });
  const [formSaving, setFormSaving] = useState(false);

  // Delete
  const [deleteMember, setDeleteMember] = useState<TeamMember | null>(null);
  const [deleteSaving, setDeleteSaving] = useState(false);

  // Derived
  const leadCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    leads.forEach((l) => {
      if (l.assignedTo) map[l.assignedTo] = (map[l.assignedTo] ?? 0) + 1;
    });
    return map;
  }, [leads]);

  const filteredMembers = useMemo(
    () =>
      members.filter((m) => {
        if (
          roleFilter !== "all" &&
          !m.roles.includes(roleFilter) &&
          !(roleFilter === "owner" && m.isOwner)
        )
          return false;
        if (searchQuery) {
          const q = searchQuery.toLowerCase();
          if (![m.fullName, m.email, m.phone, m.area].some((f) => f?.toLowerCase().includes(q)))
            return false;
        }
        return true;
      }),
    [members, roleFilter, searchQuery]
  );

  const activeCount = members.filter((m) => m.isActive).length;
  const totalLeads = leads.filter((l) => !!l.assignedTo).length;
  const hotRoleCount = members.filter((m) =>
    m.roles.some((r) => ["sales", "designer"].includes(r))
  ).length;

  // Handlers
  const openAdd = () => {
    setForm({ fullName: "", email: "", phone: "", area: "", roles: ["sales"] });
    setIsAddOpen(true);
  };

  const openEdit = (m: TeamMember) => {
    setDetailMember(null);
    setEditMember(m);
    setForm({
      fullName: m.fullName,
      email: m.email,
      phone: m.phone || "",
      area: m.area || "",
      roles: [...m.roles],
    });
  };

  const handleSave = async () => {
    if (!form.fullName || !form.email) return;
    setFormSaving(true);
    try {
      if (editMember) {
        await updateMember(editMember.id, {
          fullName: form.fullName,
          phone: form.phone,
          area: form.area,
          roles: form.roles,
        });
        toast({ title: "Updated", description: `${form.fullName} updated.` });
        setEditMember(null);
      } else {
        await addMember({
          fullName: form.fullName,
          email: form.email,
          phone: form.phone,
          area: form.area,
          roles: form.roles,
        });
        toast({
          title: "Employee added",
          description: "Click the card and go to the Access tab to grant login.",
        });
        setIsAddOpen(false);
      }
    } catch {
      toast({ title: "Error", variant: "destructive" });
    } finally {
      setFormSaving(false);
    }
  };

  const handleToggleActive = async (m: TeamMember) => {
    await updateMember(m.id, { isActive: !m.isActive });
    // Update detail member state if it's the same member
    if (detailMember?.id === m.id) {
      setDetailMember((prev) => prev ? { ...prev, isActive: !prev.isActive } : null);
    }
    toast({ title: m.isActive ? "Deactivated" : "Activated" });
  };

  const handleDelete = async () => {
    if (!deleteMember) return;
    setDeleteSaving(true);
    try {
      await removeMember(deleteMember.id);
      toast({
        title: "Removed",
        description: `${deleteMember.fullName} removed from your team.`,
      });
      setDeleteMember(null);
      setDetailMember(null);
    } catch {
      toast({ title: "Error", variant: "destructive" });
    } finally {
      setDeleteSaving(false);
    }
  };

  // Loading skeleton
  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="h-7 w-36 bg-gray-200 rounded-lg animate-pulse" />
          <div className="h-9 w-32 bg-gray-200 rounded-lg animate-pulse" />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-20 bg-gray-100 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-48 bg-gray-100 rounded-2xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 1. HEADER */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h1 className="text-[20px] font-bold text-[#0A0A0A] flex items-center gap-2">
          Employees
          <span className="inline-flex items-center justify-center h-5 min-w-[20px] px-1.5 rounded text-[11px] font-semibold bg-black/[0.06] text-[#3D3D3D]">
            {members.length}
          </span>
        </h1>
        <Button
          onClick={openAdd}
          className="bg-[#0A0A0A] text-white hover:bg-[#1A1A1A] gap-1.5"
        >
          <Plus className="h-4 w-4" /> Add Member
        </Button>
      </div>

      {/* 2. STATS STRIP */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Total", value: members.length, icon: "👥" },
          { label: "Active", value: activeCount, icon: "✅" },
          { label: "Leads Assigned", value: totalLeads, icon: "📋" },
          { label: "Sales + Design", value: hotRoleCount, icon: "🔥" },
        ].map((stat) => (
          <div
            key={stat.label}
            className="bg-white rounded-xl border border-gray-100 px-4 py-3 flex items-center gap-3"
          >
            <span className="text-xl">{stat.icon}</span>
            <div>
              <p className="text-xs text-gray-400">{stat.label}</p>
              <p className="text-lg font-bold text-gray-900">{stat.value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* 3. FILTER TABS + SEARCH */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex gap-1.5 overflow-x-auto pb-1 flex-1">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.value}
              onClick={() => setRoleFilter(tab.value)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap ${
                roleFilter === tab.value
                  ? "bg-[#0A0A0A] text-white"
                  : "text-[#8A8A8A] hover:text-[#0A0A0A]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="relative w-56">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#8A8A8A]" />
          <Input
            placeholder="Search team..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-8 text-sm border-black/[0.08]"
          />
        </div>
      </div>

      {/* 4. CONTENT */}
      {members.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-4">
          <div className="h-16 w-16 rounded-full bg-gray-100 flex items-center justify-center">
            <Users className="h-8 w-8 text-gray-400" />
          </div>
          <div className="text-center">
            <h3 className="font-semibold text-gray-900">No team members yet</h3>
            <p className="text-sm text-gray-500 mt-1">Add your first employee to get started.</p>
          </div>
          <Button onClick={openAdd} className="bg-gray-900 text-white hover:bg-gray-800 gap-1.5">
            <Plus className="h-4 w-4" /> Add Employee
          </Button>
        </div>
      ) : filteredMembers.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 gap-2">
          <p className="text-gray-400 text-sm">No employees match your filters.</p>
          <button
            onClick={() => { setRoleFilter("all"); setSearchQuery(""); }}
            className="text-xs text-gray-500 underline hover:text-gray-700"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredMembers.map((m) => (
            <EmployeeCard
              key={m.id}
              member={m}
              leadCount={leadCountMap[m.id] ?? 0}
              onClick={() => setDetailMember(m)}
            />
          ))}
        </div>
      )}

      {/* 5. DETAIL PANEL */}
      <DetailPanel
        member={detailMember}
        leads={leads}
        tenantId={tenantId}
        onEdit={openEdit}
        onDelete={(m) => setDeleteMember(m)}
        onToggleActive={handleToggleActive}
        onClose={() => setDetailMember(null)}
      />

      {/* 6. ADD / EDIT DRAWER */}
      <AddEditDrawer
        open={isAddOpen || !!editMember}
        isEdit={!!editMember}
        member={editMember}
        form={form}
        setForm={setForm}
        saving={formSaving}
        onSave={handleSave}
        onClose={() => {
          setIsAddOpen(false);
          setEditMember(null);
        }}
      />

      {/* 7. DELETE DIALOG */}
      <DeleteDialog
        member={deleteMember}
        saving={deleteSaving}
        onDelete={handleDelete}
        onClose={() => setDeleteMember(null)}
      />
    </div>
  );
}

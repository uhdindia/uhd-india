"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import ImageUpload from "@/components/ui/ImageUpload";
import { Loader2, X } from "lucide-react";
import type { Employee } from "@/hooks/useEmployees";
import type { CreateProjectDirectData } from "@/hooks/useProjects";

interface CreateProjectModalProps {
  open: boolean;
  onClose: () => void;
  employees: Employee[];
  onCreate: (data: CreateProjectDirectData) => Promise<string>;
}

const ROOM_FIELDS = [
  { key: "bedrooms",    label: "Bedrooms"    },
  { key: "bathrooms",   label: "Bathrooms"   },
  { key: "kitchen",     label: "Kitchen"     },
  { key: "living_room", label: "Living Room" },
  { key: "dining",      label: "Dining"      },
  { key: "office",      label: "Office"      },
] as const;

type RoomKey = (typeof ROOM_FIELDS)[number]["key"];

const EMPTY_ROOMS: Record<RoomKey, string> = {
  bedrooms: "", bathrooms: "", kitchen: "",
  living_room: "", dining: "", office: "",
};

function SectionHeader({ title }: { title: string }) {
  return (
    <div className="pt-5 first:pt-0">
      <p className="text-[10px] font-[700] uppercase tracking-[0.10em] text-[#8A8A8A] pb-1 border-b border-[rgba(0,0,0,0.07)]">
        {title}
      </p>
    </div>
  );
}

export default function CreateProjectModal({
  open,
  onClose,
  employees,
  onCreate,
}: CreateProjectModalProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Section 1 — Project Basics
  const [projectName, setProjectName]     = useState("");
  const [projectType, setProjectType]     = useState("");
  const [description, setDescription]     = useState("");

  // Section 2 — Client Details
  const [clientName,  setClientName]  = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientCity,  setClientCity]  = useState("");

  // Section 3 — Site Details
  const [carpetArea,          setCarpetArea]          = useState("");
  const [rooms,               setRooms]               = useState<Record<RoomKey, string>>(EMPTY_ROOMS);
  const [stylePreference,     setStylePreference]     = useState("");
  const [specialRequirements, setSpecialRequirements] = useState("");

  // Section 4 — Timeline & Budget
  const [startDate,    setStartDate]    = useState("");
  const [endDate,      setEndDate]      = useState("");
  const [totalAmount,  setTotalAmount]  = useState("");

  // Section 5 — Team
  const [assignedDesigner,    setAssignedDesigner]    = useState("none");
  const [assignedSupervisor,  setAssignedSupervisor]  = useState("none");
  const [assignedManager,     setAssignedManager]     = useState("none");

  // Section 6 — Site Photos
  const [sitePhotos, setSitePhotos] = useState<string[]>([]);

  const designers   = employees.filter((e) => e.roles.includes("designer")        && e.isActive);
  const supervisors = employees.filter((e) => e.roles.includes("site_supervisor") && e.isActive);
  const managers    = employees.filter((e) => e.isActive && (
    e.roles.includes("project_manager") || e.roles.includes("manager") ||
    e.roles.includes("admin") || e.roles.includes("owner")
  ));

  function resetForm() {
    setProjectName(""); setProjectType(""); setDescription("");
    setClientName(""); setClientPhone(""); setClientEmail(""); setClientCity("");
    setCarpetArea(""); setRooms({ ...EMPTY_ROOMS });
    setStylePreference(""); setSpecialRequirements("");
    setStartDate(""); setEndDate(""); setTotalAmount("");
    setAssignedDesigner("none"); setAssignedSupervisor("none"); setAssignedManager("none");
    setSitePhotos([]); setError("");
  }

  function handleClose() {
    if (saving) return;
    resetForm();
    onClose();
  }

  const handleSubmit = async () => {
    if (!projectName.trim()) { setError("Project name is required."); return; }
    if (!clientName.trim())  { setError("Client name is required.");  return; }
    if (!projectType)        { setError("Project type is required.");  return; }

    setSaving(true);
    setError("");
    try {
      const roomsData: Record<string, number> = {};
      ROOM_FIELDS.forEach(({ key }) => {
        const n = parseInt(rooms[key]);
        if (!isNaN(n) && n > 0) roomsData[key] = n;
      });

      await onCreate({
        project_name:         projectName.trim(),
        project_type:         projectType,
        description:          description.trim() || undefined,
        client_name:          clientName.trim(),
        client_phone:         clientPhone.trim()  || undefined,
        client_email:         clientEmail.trim()  || undefined,
        client_city:          clientCity.trim()   || undefined,
        carpet_area:          carpetArea ? Number(carpetArea) : undefined,
        rooms:                Object.keys(roomsData).length > 0 ? roomsData : undefined,
        style_preference:     stylePreference     || undefined,
        special_requirements: specialRequirements.trim() || undefined,
        start_date:           startDate            || undefined,
        expected_end_date:    endDate              || undefined,
        total_amount:         totalAmount ? Number(totalAmount) : undefined,
        assigned_designer:    assignedDesigner    !== "none" ? assignedDesigner    : undefined,
        assigned_to:          assignedManager     !== "none" ? assignedManager     : undefined,
        assigned_supervisor:  assignedSupervisor  !== "none" ? assignedSupervisor  : undefined,
        site_photo_urls:      sitePhotos.length > 0 ? sitePhotos : undefined,
      });

      resetForm();
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to create project. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
      <DialogContent
        className="max-w-2xl max-h-[92vh] overflow-y-auto"
        style={{ background: "#fff" }}
      >
        <DialogHeader>
          <DialogTitle className="text-[18px] font-bold text-[#0A0A0A]">
            Create New Project
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3 pb-2">
          {/* ── Section 1: Project Basics ── */}
          <SectionHeader title="Project Basics" />
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <Label className="text-[12px] font-[600]">Project Name *</Label>
              <Input
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="e.g. Sharma Residence – Full Interior"
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-[12px] font-[600]">Project Type *</Label>
              <Select value={projectType} onValueChange={setProjectType}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="New Construction">New Construction</SelectItem>
                  <SelectItem value="Renovation">Renovation</SelectItem>
                  <SelectItem value="Old Building Renovation">Old Building Renovation</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2">
              <Label className="text-[12px] font-[600]">Scope of Work</Label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief description of the project scope…"
                rows={2}
                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-[13px] placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-none"
              />
            </div>
          </div>

          {/* ── Section 2: Client Details ── */}
          <SectionHeader title="Client Details" />
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <Label className="text-[12px] font-[600]">Client Name *</Label>
              <Input
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Full name"
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-[12px] font-[600]">Phone</Label>
              <Input
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-[12px] font-[600]">Email</Label>
              <Input
                type="email"
                value={clientEmail}
                onChange={(e) => setClientEmail(e.target.value)}
                placeholder="client@email.com"
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-[12px] font-[600]">City</Label>
              <Input
                value={clientCity}
                onChange={(e) => setClientCity(e.target.value)}
                placeholder="City"
                className="mt-1"
              />
            </div>
          </div>

          {/* ── Section 3: Site Details ── */}
          <SectionHeader title="Site Details" />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-[12px] font-[600]">Carpet Area (sq ft)</Label>
              <Input
                type="number"
                min="0"
                value={carpetArea}
                onChange={(e) => setCarpetArea(e.target.value)}
                placeholder="e.g. 1200"
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-[12px] font-[600]">Style Preference</Label>
              <Select value={stylePreference} onValueChange={setStylePreference}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select style" />
                </SelectTrigger>
                <SelectContent>
                  {["Modern","Contemporary","Traditional","Minimalist","Luxury","Industrial"].map((s) => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="col-span-2">
              <Label className="text-[12px] font-[600] block mb-2">Rooms</Label>
              <div className="grid grid-cols-3 gap-2">
                {ROOM_FIELDS.map(({ key, label }) => (
                  <div key={key}>
                    <Label className="text-[10px] text-[#8A8A8A]">{label}</Label>
                    <Input
                      type="number"
                      min="0"
                      value={rooms[key]}
                      onChange={(e) => setRooms((prev) => ({ ...prev, [key]: e.target.value }))}
                      placeholder="0"
                      className="h-8 text-[13px] mt-0.5"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="col-span-2">
              <Label className="text-[12px] font-[600]">Special Requirements</Label>
              <textarea
                value={specialRequirements}
                onChange={(e) => setSpecialRequirements(e.target.value)}
                placeholder="Any special needs, accessibility requirements, or preferences…"
                rows={2}
                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-[13px] placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-none"
              />
            </div>
          </div>

          {/* ── Section 4: Timeline & Budget ── */}
          <SectionHeader title="Timeline & Budget" />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-[12px] font-[600]">Start Date</Label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-[12px] font-[600]">Expected End Date</Label>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-[12px] font-[600]">Project Value (₹)</Label>
              <Input
                type="number"
                min="0"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                placeholder="e.g. 1500000"
                className="mt-1"
              />
            </div>
          </div>

          {/* ── Section 5: Team Assignment ── */}
          <SectionHeader title="Team Assignment" />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-[12px] font-[600]">Project Manager</Label>
              <Select value={assignedManager} onValueChange={setAssignedManager}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select PM" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— Unassigned —</SelectItem>
                  {managers.map((e) => (
                    <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[12px] font-[600]">Designer</Label>
              <Select value={assignedDesigner} onValueChange={setAssignedDesigner}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select designer" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— Unassigned —</SelectItem>
                  {designers.map((e) => (
                    <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[12px] font-[600]">Site Supervisor</Label>
              <Select value={assignedSupervisor} onValueChange={setAssignedSupervisor}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select supervisor" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— Unassigned —</SelectItem>
                  {supervisors.map((e) => (
                    <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* ── Section 6: Site Photos ── */}
          <SectionHeader title="Site Photos (optional)" />
          <div className="grid grid-cols-3 gap-3">
            {sitePhotos.map((url, i) => (
              <div key={i} className="relative group rounded-lg overflow-hidden border border-[rgba(0,0,0,0.1)]">
                <img
                  src={url}
                  alt={`Site photo ${i + 1}`}
                  className="w-full h-28 object-cover"
                />
                <button
                  type="button"
                  onClick={() => setSitePhotos((prev) => prev.filter((_, idx) => idx !== i))}
                  className="absolute top-1 right-1 bg-black/60 text-white rounded-full w-5 h-5 flex items-center justify-center hover:bg-black/80 transition-colors"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
            {sitePhotos.length < 6 && (
              <ImageUpload
                folder="projects"
                accept="image/*"
                label=""
                onUpload={(url) => setSitePhotos((prev) => [...prev, url])}
                tilePreview
                className="h-28"
              />
            )}
          </div>

          {/* Error */}
          {error && (
            <p className="text-[13px] font-[500] text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-[rgba(0,0,0,0.07)]">
          <Button variant="outline" onClick={handleClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={saving}
            className="bg-[#E8A020] hover:bg-[#D09010] text-white font-[600]"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Creating…
              </>
            ) : (
              "Create Project"
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

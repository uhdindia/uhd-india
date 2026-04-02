import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/supabaseServer";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const supabase = getSupabaseAdmin();

  // 1. Get employee record — match by auth_uid or email as fallback
  const { data: emp } = await supabase
    .from("employees")
    .select("id, roles, auth_uid")
    .or(`auth_uid.eq.${user.id},email.eq.${user.email}`)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  if (!emp) {
    return NextResponse.json({ error: "Employee not found" }, { status: 404 });
  }

  // Backfill auth_uid if it was matched via email
  if (!emp.auth_uid) {
    supabase.from("employees").update({ auth_uid: user.id }).eq("id", emp.id).then(() => {});
  }

  const roles: string[] = emp.roles ?? [];
  const isAdminOrOwner = roles.includes("admin") || roles.includes("owner");

  // 2. Build role-based filter parts (only use guaranteed-existing columns)
  const filterParts: string[] = [];
  if (roles.includes("designer")) filterParts.push(`assigned_designer.eq.${emp.id}`);
  if (roles.includes("project_manager") || roles.includes("manager")) {
    filterParts.push(`assigned_to.eq.${emp.id}`);
  }

  const isSupervisor = roles.includes("site_supervisor");
  if (isSupervisor) filterParts.push(`assigned_supervisor.eq.${emp.id}`);

  const isAccountant = roles.includes("accountant");
  if (isAccountant) filterParts.push(`assigned_accountant.eq.${emp.id}`);

  // Non-admin with no matching role → empty result
  if (!isAdminOrOwner && filterParts.length === 0) {
    return NextResponse.json({ projects: [] });
  }

  // 3. Fetch projects
  let query = supabase
    .from("projects")
    .select("*")
    .order("created_at", { ascending: false });

  if (!isAdminOrOwner && filterParts.length > 0) {
    query = query.or(filterParts.join(","));
  }

  let { data: projectRows, error: projErr } = await query;

  // If query fails because a column doesn't exist yet (e.g. assigned_supervisor migration pending),
  // retry with only the columns we know exist (assigned_to, assigned_designer)
  if (projErr && projErr.message?.includes("does not exist")) {
    const safeParts = filterParts.filter(
      f => !f.startsWith("assigned_supervisor") && !f.startsWith("assigned_accountant")
    );
    let retryQuery = supabase.from("projects").select("*").order("created_at", { ascending: false });
    if (!isAdminOrOwner && safeParts.length > 0) {
      retryQuery = retryQuery.or(safeParts.join(","));
    } else if (!isAdminOrOwner && safeParts.length === 0) {
      // No safe filters — return empty rather than all projects
      return NextResponse.json({ projects: [] });
    }
    const retryRes = await retryQuery;
    projectRows = retryRes.data;
    projErr = retryRes.error;
  }

  if (projErr) {
    return NextResponse.json({ error: (projErr as any).message }, { status: 500 });
  }

  const projects = projectRows ?? [];
  const projectIds = projects.map((r: any) => r.id);

  if (projectIds.length === 0) {
    return NextResponse.json({ projects: [] });
  }

  // 4. Batch fetch phases + tasks
  const [phasesRes, tasksRes] = await Promise.all([
    supabase
      .from("project_phases")
      .select("id, project_id, name, sort_order")
      .in("project_id", projectIds)
      .order("sort_order", { ascending: true }),
    supabase
      .from("project_tasks")
      .select("id, phase_id, project_id, name, status, due_date")
      .in("project_id", projectIds)
      .order("created_at", { ascending: true }),
  ]);

  const taskList = tasksRes.data ?? [];

  // Collect unique employee IDs for name lookup
  // Pre-parse plan JSON for fallback IDs before building empIds
  const planByProject: Record<string, any> = {};
  projects.forEach((r: any) => {
    try { planByProject[r.id] = r.plan ? (typeof r.plan === "string" ? JSON.parse(r.plan) : r.plan) : {}; } catch { planByProject[r.id] = {}; }
  });

  const empIds = new Set<string>();
  projects.forEach((r: any) => {
    const plan = planByProject[r.id] ?? {};
    if (r.assigned_designer) empIds.add(r.assigned_designer);
    if (r.assigned_to) empIds.add(r.assigned_to);
    if (r.assigned_supervisor) empIds.add(r.assigned_supervisor);
    // Fallback: supervisor/accountant may be stored in plan JSON if column doesn't exist yet
    if (!r.assigned_supervisor && plan.assigned_supervisor) empIds.add(plan.assigned_supervisor);
    if (!r.assigned_accountant && plan.assigned_accountant) empIds.add(plan.assigned_accountant);
  });
  const empMap: Record<string, string> = {};
  if (empIds.size > 0) {
    const { data: emps } = await supabase
      .from("employees")
      .select("id, name")
      .in("id", [...empIds]);
    (emps ?? []).forEach((e: any) => { empMap[e.id] = e.name ?? ""; });
  }

  // Count overdue tasks per project
  const nowIso = new Date().toISOString();
  const overdueMap: Record<string, number> = {};
  taskList.forEach((t: any) => {
    if (t.due_date && t.due_date < nowIso && t.status !== "completed") {
      overdueMap[t.project_id] = (overdueMap[t.project_id] ?? 0) + 1;
    }
  });

  // Skip fetching attachments/comments here — they're lazy-loaded when a project is opened.
  const tasksByPhase = new Map<string, any[]>();
  taskList.forEach((t: any) => {
    if (!tasksByPhase.has(t.phase_id)) tasksByPhase.set(t.phase_id, []);
    tasksByPhase.get(t.phase_id)!.push({
      id: t.id,
      title: t.name ?? "",
      status: t.status ?? "pending",
      dueDate: t.due_date ?? undefined,
      attachments: [],
      comments: [],
    });
  });

  // 7. Stitch projects with phases/tasks
  const enriched = projects.map((r: any) => {
    const phases = (phasesRes.data ?? [])
      .filter((ph: any) => ph.project_id === r.id)
      .map((ph: any) => ({
        id: ph.id,
        name: ph.name ?? "",
        tasks: tasksByPhase.get(ph.id) ?? [],
      }));

    // Use pre-parsed plan (already done above)
    const plan: Record<string, any> = planByProject[r.id] ?? {};

    return {
      id: r.id,
      name: r.project_name ?? r.client_name ?? "Untitled Project",
      clientName: r.client_name ?? "",
      clientPhone: r.client_phone ?? "",
      clientEmail: r.client_email ?? "",
      clientCity: r.client_city ?? "",
      projectType: r.project_type ?? "",
      carpetArea: r.carpet_area ? Number(r.carpet_area) : null,
      status: r.status ?? "planning",
      startDate: r.start_date,
      endDate: r.expected_end_date,
      phases,
      totalBudget: Number(r.total_amount) || 0,
      healthStatus: r.health_status ?? "on_track",
      rooms: plan.rooms ?? null,
      stylePreference: plan.style_preference ?? "",
      specialRequirements: plan.special_requirements ?? "",
      description: plan.description ?? "",
      // assigned_supervisor / assigned_accountant may not exist as DB columns yet (migration pending)
      // Fall back to plan JSON where the old route stored them
      assignedDesignerId: r.assigned_designer ?? null,
      assignedDesignerName: r.assigned_designer ? (empMap[r.assigned_designer] ?? "") : "",
      assignedSupervisorId: r.assigned_supervisor ?? plan.assigned_supervisor ?? null,
      assignedSupervisorName: (() => {
        const id = r.assigned_supervisor ?? plan.assigned_supervisor;
        return id ? (empMap[id] ?? "") : "";
      })(),
      assignedToName: r.assigned_to ? (empMap[r.assigned_to] ?? "") : "",
      overdueTaskCount: overdueMap[r.id] ?? 0,
      projectProgress: Number(r.project_progress) || 0,
      updatedAt: r.updated_at ?? null,
    };
  });

  return NextResponse.json({ projects: enriched });
}

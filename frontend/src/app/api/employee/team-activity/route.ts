import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/supabaseServer";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const supabase = getSupabaseAdmin();

  // Get employee record for the PM
  const { data: emp } = await supabase
    .from("employees")
    .select("id, roles")
    .or(`auth_uid.eq.${user.id},email.eq.${user.email}`)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  if (!emp) return NextResponse.json({ team: [] });

  const roles: string[] = emp.roles ?? [];
  const isAdmin = roles.includes("admin") || roles.includes("owner");

  // Fetch PM's projects to know which team members are involved
  let projQuery = supabase
    .from("projects")
    .select("id, assigned_designer, assigned_supervisor, assigned_to");
  if (!isAdmin) {
    projQuery = projQuery.or(`assigned_to.eq.${emp.id}`);
  }
  const { data: projectRows } = await projQuery;
  const projects = projectRows ?? [];

  // Collect unique designer + supervisor IDs
  const empIds = new Set<string>();
  projects.forEach((p: any) => {
    if (p.assigned_designer) empIds.add(p.assigned_designer);
    if (p.assigned_supervisor) empIds.add(p.assigned_supervisor);
  });

  if (empIds.size === 0) return NextResponse.json({ team: [] });

  // Fetch employee details (including auth_uid so we can match activity log)
  const { data: emps } = await supabase
    .from("employees")
    .select("id, name, roles, auth_uid")
    .in("id", [...empIds]);

  // Build auth_uid → employee mapping for activity log lookup
  // project_activity_log.performed_by stores auth.users UUID (not employees.id)
  const authUids = (emps ?? []).map((e: any) => e.auth_uid).filter(Boolean);
  const authUidToEmpId: Record<string, string> = {};
  (emps ?? []).forEach((e: any) => {
    if (e.auth_uid) authUidToEmpId[e.auth_uid] = e.id;
  });

  // Fetch most recent activity per team member
  let lastActivity: Record<string, string> = {};
  if (authUids.length > 0) {
    const { data: logs } = await supabase
      .from("project_activity_log")
      .select("performed_by, created_at")
      .in("performed_by", authUids)
      .order("created_at", { ascending: false })
      .limit(500);

    // Map: employeeId → most recent created_at
    (logs ?? []).forEach((l: any) => {
      const empId = authUidToEmpId[l.performed_by];
      if (empId && !lastActivity[empId]) lastActivity[empId] = l.created_at;
    });
  }

  const team = (emps ?? []).map((e: any) => ({
    id: e.id,
    name: e.name ?? "",
    roles: e.roles ?? [],
    lastActivity: lastActivity[e.id] ?? null,
    projectCount: projects.filter((p: any) =>
      p.assigned_designer === e.id || p.assigned_supervisor === e.id
    ).length,
  }));

  return NextResponse.json({ team });
}

import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { verifyAuth } from "@/lib/supabaseServer";

/**
 * GET /api/my-estimates?tenantId=xxx[&email=xxx]
 * Returns estimates AND direct projects (client_email match) for the authenticated customer.
 */
export async function GET(req: NextRequest) {
  const tenantId = req.nextUrl.searchParams.get("tenantId");
  if (!tenantId) {
    return NextResponse.json({ error: "tenantId is required" }, { status: 400 });
  }

  let email: string;
  const authHeader = req.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const { user, response: authError } = await verifyAuth(req);
    if (authError) return authError;
    if (!user?.email) {
      return NextResponse.json({ error: "Token missing email claim" }, { status: 401 });
    }
    email = user.email.toLowerCase();
  } else {
    const emailParam = req.nextUrl.searchParams.get("email");
    if (!emailParam) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    email = emailParam.toLowerCase();
  }

  try {
    const supabase = getSupabaseAdmin();

    // ── 1. Estimates (original logic) ────────────────────────────────────────
    const { data: estimates, error } = await supabase
      .from("estimates")
      .select("*")
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false });

    if (error) throw error;

    const filtered = (estimates || []).filter((e: any) => {
      const ci = e.customer_info || {};
      return (ci.email || "").toLowerCase() === email;
    });

    const estimateResults = await Promise.all(
      filtered.map(async (e: any) => {
        const ci = e.customer_info ?? {};
        const ps = e.project_summary ?? {};

        let attachments: Array<{ name: string; url: string; taskName: string }> = [];
        if (e.project_id) {
          try {
            const { data: tasks } = await supabase
              .from("project_tasks")
              .select("id,name")
              .eq("project_id", e.project_id)
              .limit(50);

            if (tasks?.length) {
              const taskIds = tasks.map((t: any) => t.id);
              const taskNameMap = new Map(tasks.map((t: any) => [t.id, t.name]));
              const { data: attData } = await supabase
                .from("task_attachments")
                .select("task_id,name,url")
                .in("task_id", taskIds)
                .limit(100);

              (attData || []).forEach((a: any) => {
                attachments.push({ name: a.name ?? "", url: a.url ?? "", taskName: taskNameMap.get(a.task_id) ?? "" });
              });
            }
          } catch { /* non-fatal */ }
        }

        return {
          id: e.id,
          customerEmail: ci.email ?? "",
          customerName: ci.name ?? "",
          customerPhone: ci.phone ?? "",
          customerCity: ci.city ?? "",
          segment: ps.segment ?? e.segment ?? "",
          plan: ps.plan ?? e.plan ?? "",
          carpetArea: ps.carpetArea ?? e.carpet_area ?? 0,
          totalAmount: e.total_amount ?? 0,
          estimatedAmount: e.total_amount ?? 0,
          status: e.status ?? "pending",
          createdAt: e.created_at ?? null,
          tenantId: e.tenant_id ?? tenantId,
          pdfUrl: e.pdf_url ?? null,
          costSummary: ps.costSummary ?? null,
          timeline: e.timeline ?? [],
          projectId: e.project_id ?? null,
          attachments,
        };
      })
    );

    // ── 2. Direct projects (client_email match) ───────────────────────────────
    const { data: projects } = await supabase
      .from("projects")
      .select("id,project_name,status,health_status,project_progress,start_date,expected_end_date,total_amount,client_name,client_email,tenant_id")
      .eq("tenant_id", tenantId)
      .ilike("client_email", email);

    const projectResults = await Promise.all(
      (projects ?? []).map(async (project: any) => {
        // Fetch phases
        const { data: phases } = await supabase
          .from("project_phases")
          .select("id,name,status,sort_order")
          .eq("project_id", project.id)
          .order("sort_order", { ascending: true });

        // Compute per-phase progress from tasks
        const phaseIds = (phases ?? []).map((p: any) => p.id);
        let tasksByPhase: Record<string, any[]> = {};
        if (phaseIds.length) {
          const { data: tasks } = await supabase
            .from("project_tasks")
            .select("id,phase_id,status")
            .in("phase_id", phaseIds);
          for (const t of (tasks ?? [])) {
            if (!tasksByPhase[t.phase_id]) tasksByPhase[t.phase_id] = [];
            tasksByPhase[t.phase_id].push(t);
          }
        }

        const phaseSummaries = (phases ?? []).map((p: any) => {
          const tasks = tasksByPhase[p.id] ?? [];
          const done = tasks.filter((t: any) => t.status === "completed").length;
          const progress = tasks.length > 0 ? Math.round((done / tasks.length) * 100) : 0;
          return { name: p.name, status: p.status, progressPercentage: progress, order: p.sort_order };
        });

        // Fetch attachments for this project
        let attachments: Array<{ name: string; url: string; taskName: string }> = [];
        try {
          const { data: tasks } = await supabase
            .from("project_tasks")
            .select("id,name")
            .eq("project_id", project.id)
            .limit(50);
          if (tasks?.length) {
            const taskIds = tasks.map((t: any) => t.id);
            const taskNameMap = new Map(tasks.map((t: any) => [t.id, t.name]));
            const { data: attData } = await supabase
              .from("task_attachments")
              .select("task_id,name,url")
              .in("task_id", taskIds)
              .limit(100);
            (attData || []).forEach((a: any) => {
              attachments.push({ name: a.name ?? "", url: a.url ?? "", taskName: taskNameMap.get(a.task_id) ?? "" });
            });
          }
        } catch { /* non-fatal */ }

        return {
          id: project.id,
          customerEmail: email,
          customerName: project.client_name ?? "",
          segment: "Project",
          plan: project.project_name,
          carpetArea: 0,
          totalAmount: project.total_amount ?? 0,
          estimatedAmount: project.total_amount ?? 0,
          status: project.status ?? "in_progress",
          createdAt: project.start_date ?? null,
          tenantId: project.tenant_id ?? tenantId,
          pdfUrl: null,
          costSummary: null,
          timeline: [],
          projectId: project.id,
          attachments,
          projectSummary: {
            status: project.status,
            healthStatus: project.health_status,
            projectProgress: project.project_progress ?? 0,
            phases: phaseSummaries,
          },
        };
      })
    );

    // Merge: estimates first, then direct projects (deduplicate by projectId)
    const estimateProjectIds = new Set(estimateResults.map((e: any) => e.projectId).filter(Boolean));
    const deduped = projectResults.filter((p: any) => !estimateProjectIds.has(p.id));

    return NextResponse.json({ estimates: [...estimateResults, ...deduped] });
  } catch (err: any) {
    console.error("my-estimates error:", err);
    return NextResponse.json({ error: err.message || "Failed to fetch estimates" }, { status: 500 });
  }
}

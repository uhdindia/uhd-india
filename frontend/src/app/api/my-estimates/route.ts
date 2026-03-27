import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { verifyAuth } from "@/lib/supabaseServer";

/**
 * GET /api/my-estimates?tenantId=xxx
 * Returns all estimates for the authenticated customer.
 */
export async function GET(req: NextRequest) {
  const tenantId = req.nextUrl.searchParams.get("tenantId");
  if (!tenantId) {
    return NextResponse.json({ error: "tenantId is required" }, { status: 400 });
  }

  const { user, response: authError } = await verifyAuth(req);
  if (authError) return authError;

  const email = user!.email?.toLowerCase();
  if (!email) {
    return NextResponse.json({ error: "Token missing email claim" }, { status: 401 });
  }

  try {
    const supabase = getSupabaseAdmin();

    // Fetch estimates where customer email matches
    const { data: estimates, error } = await supabase
      .from("estimates")
      .select("*")
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false });

    if (error) throw error;

    // Filter by customer email (stored in customer_info JSONB)
    const filtered = (estimates || []).filter((e: any) => {
      const ci = e.customer_info || {};
      return (ci.email || "").toLowerCase() === email;
    });

    const result = await Promise.all(
      filtered.map(async (e: any) => {
        const ci = e.customer_info ?? {};
        const ps = e.project_summary ?? {};

        const estimateFields = {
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
        };

        // Fetch task attachments from linked project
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

        return { ...estimateFields, attachments };
      })
    );

    return NextResponse.json({ estimates: result });
  } catch (err: any) {
    console.error("my-estimates error:", err);
    return NextResponse.json({ error: err.message || "Failed to fetch estimates" }, { status: 500 });
  }
}

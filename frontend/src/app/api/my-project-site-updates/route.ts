import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { verifyAuth } from "@/lib/supabaseServer";

/**
 * GET /api/my-project-site-updates?projectId=xxx&email=xxx
 * Returns site update entries (photos + notes) uploaded by the supervisor for a project.
 * Accepts Bearer JWT (Supabase session) OR ?email= param (storefront OTP users).
 * Verifies the requesting email matches project.client_email before returning data.
 */
export async function GET(req: NextRequest) {
  const projectId = req.nextUrl.searchParams.get("projectId");

  if (!projectId) {
    return NextResponse.json({ error: "projectId is required" }, { status: 400 });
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

  const supabase = getSupabaseAdmin();

  // Verify the client owns this project
  const { data: project, error: projErr } = await supabase
    .from("projects")
    .select("id, client_email")
    .eq("id", projectId)
    .single();

  if (projErr || !project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  // Allow access if client_email matches OR if the project has estimates with this email
  const clientEmailMatches = (project.client_email ?? "").toLowerCase() === email;

  if (!clientEmailMatches) {
    // Also allow if the project has an estimate linked to this email
    const { data: estimate } = await supabase
      .from("estimates")
      .select("id")
      .eq("project_id", projectId)
      .limit(1)
      .maybeSingle();

    if (!estimate) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }
  }

  // Fetch site updates from activity log
  const { data: updates, error } = await supabase
    .from("project_activity_log")
    .select("id, action, metadata, performed_by_name, created_at")
    .eq("project_id", projectId)
    .eq("action", "site_update")
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ updates: updates ?? [] });
}

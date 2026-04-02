import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/supabaseServer";
import { createProjectFromLead } from "@/lib/services/projectService";

export async function POST(req: NextRequest) {
  const auth = await verifyAuth(req);
  if (!auth?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { lead, tenantId } = await req.json();
    if (!lead?.id) return NextResponse.json({ error: "lead.id required" }, { status: 400 });

    const projectId = await createProjectFromLead(lead, tenantId ?? "");
    return NextResponse.json({ projectId });
  } catch (err: any) {
    console.error("POST /api/projects/from-lead error:", err);
    return NextResponse.json({ error: err.message || "Failed to create project" }, { status: 500 });
  }
}

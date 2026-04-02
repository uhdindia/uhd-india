import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { verifyAuth } from "@/lib/supabaseServer";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const { id } = await params;
  try {
    const body = await req.json();
    const dbUpdates: Record<string, any> = {};
    if (body.fullName !== undefined) dbUpdates.name = body.fullName;
    if (body.phone !== undefined) dbUpdates.phone = body.phone;
    if (body.area !== undefined) dbUpdates.area = body.area;
    if (body.roles !== undefined && body.roles.length > 0) {
      dbUpdates.role = body.roles[0];
      dbUpdates.roles = body.roles;
    }
    if (body.isActive !== undefined) dbUpdates.is_active = body.isActive;

    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("employees").update(dbUpdates).eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message ?? "Unknown error" }, { status: 500 });
  }
}

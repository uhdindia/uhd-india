import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { verifyAuth } from "@/lib/supabaseServer";

export async function GET(req: NextRequest) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const tenantId = req.nextUrl.searchParams.get("tenantId");
  if (!tenantId) return NextResponse.json({ error: "tenantId required" }, { status: 400 });

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("cities")
    .select("id,name,is_enabled,tier,created_at")
    .eq("tenant_id", tenantId)
    .order("name");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(req: NextRequest) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  try {
    const { tenantId, name } = await req.json();
    if (!tenantId || !name?.trim()) return NextResponse.json({ error: "tenantId and name required" }, { status: 400 });

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("cities")
      .insert({ tenant_id: tenantId, name, is_enabled: true })
      .select("id")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ id: data.id }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message ?? "Unknown error" }, { status: 500 });
  }
}

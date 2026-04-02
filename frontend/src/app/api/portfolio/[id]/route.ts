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
    const row: Record<string, any> = {};
    if (body.title !== undefined) row.title = body.title;
    if (body.category !== undefined) row.category = body.category;
    if (body.description !== undefined) row.description = body.description;
    if (body.beforeImageUrl !== undefined) row.before_image_url = body.beforeImageUrl;
    if (body.afterImageUrl !== undefined) row.after_image_url = body.afterImageUrl;
    if (body.imageStyle !== undefined) row.image_style = body.imageStyle;
    if (body.location !== undefined) row.location = body.location;
    if (body.showOnHomepage !== undefined) row.show_on_homepage = body.showOnHomepage;
    if (body.sortOrder !== undefined) row.sort_order = body.sortOrder;
    if (body.youtubeUrl !== undefined) row.youtube_url = body.youtubeUrl;
    if (body.modelUrl !== undefined) row.model_url = body.modelUrl;

    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("portfolio").update(row).eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message ?? "Unknown error" }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, response } = await verifyAuth(req);
  if (!user) return response!;

  const { id } = await params;
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from("portfolio").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}

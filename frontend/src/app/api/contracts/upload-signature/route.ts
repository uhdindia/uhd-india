import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function POST(req: NextRequest) {
  try {
    const { tenantId, contractId, dataUrl, filename = "signature-partyB.png" } = await req.json();

    if (!tenantId || !contractId || !dataUrl) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const base64Data = dataUrl.replace(/^data:image\/\w+;base64,/, "");
    const buffer = Buffer.from(base64Data, "base64");

    const supabase = getSupabaseAdmin();
    const filePath = `${tenantId}/${contractId}/${filename}`;

    const { error: uploadError } = await supabase.storage
      .from("contracts")
      .upload(filePath, buffer, { contentType: "image/png", upsert: true });

    if (uploadError) throw uploadError;

    const { data: { publicUrl } } = supabase.storage.from("contracts").getPublicUrl(filePath);

    return NextResponse.json({ url: publicUrl });
  } catch (err) {
    console.error("Error uploading signature:", err);
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}

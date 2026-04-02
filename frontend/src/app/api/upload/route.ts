import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/supabaseServer";
import { uploadToCloudinary, getResourceType } from "@/lib/cloudinary";

// Max file size: 20 MB
const MAX_BYTES = 20 * 1024 * 1024;

// Allowed MIME types
const ALLOWED_MIME_PREFIXES = ["image/", "video/"];
const ALLOWED_MIME_EXACT    = [
  "model/gltf-binary",
  "model/gltf+json",
  "application/octet-stream", // .glb, .obj etc. often sent as this
  "application/pdf",
];

export async function POST(req: NextRequest) {
  try {
    const { user, response } = await verifyAuth(req);
    if (!user) return response!;

    const formData = await req.formData();
    const file     = formData.get("file") as File | null;
    const rawFolder = (formData.get("folder") as string) || "general";
    // Sanitise folder name (letters, numbers, slashes, underscores, hyphens only)
    const folder = `uhd-design/${rawFolder.replace(/[^a-z0-9/_-]/gi, "").slice(0, 64) || "general"}`;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    // Size check
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "File too large (max 20 MB)" }, { status: 413 });
    }

    // MIME check
    const mimeOk =
      ALLOWED_MIME_PREFIXES.some((p) => file.type.startsWith(p)) ||
      ALLOWED_MIME_EXACT.includes(file.type) ||
      file.type === ""; // some browsers send empty type for 3D files

    if (!mimeOk) {
      return NextResponse.json(
        { error: `File type not allowed: ${file.type}` },
        { status: 415 }
      );
    }

    const arrayBuffer  = await file.arrayBuffer();
    const buffer       = Buffer.from(arrayBuffer);
    const resourceType = getResourceType(file.name);

    const result = await uploadToCloudinary(buffer, file.name, folder, resourceType);

    return NextResponse.json({
      url:          result.secureUrl,
      publicId:     result.publicId,
      width:        result.width,
      height:       result.height,
      format:       result.format,
      resourceType: result.resourceType,
      bytes:        result.bytes,
    });
  } catch (err) {
    console.error("[upload] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Upload failed" },
      { status: 500 }
    );
  }
}

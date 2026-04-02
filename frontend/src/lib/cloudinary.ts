import crypto from "crypto";

const CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME!;
const API_KEY    = process.env.CLOUDINARY_API_KEY!;
const API_SECRET = process.env.CLOUDINARY_API_SECRET!;

export interface CloudinaryUploadResult {
  url:          string;
  secureUrl:    string;
  publicId:     string;
  width?:       number;
  height?:      number;
  format:       string;
  resourceType: string;
  bytes:        number;
}

/**
 * Upload a file buffer to Cloudinary using a server-side signed upload.
 * Supports images, 3D models (.glb/.gltf/.obj), PDFs, and other raw files.
 *
 * @param fileBuffer  - Node Buffer of the file
 * @param filename    - Original filename (used for extension detection)
 * @param folder      - Cloudinary folder path, e.g. "uhd-design/portfolio"
 * @param resourceType - "image" | "raw" | "video" | "auto" (default: "auto")
 */
export async function uploadToCloudinary(
  fileBuffer: Buffer,
  filename: string,
  folder = "uhd-design/general",
  resourceType: "image" | "raw" | "video" | "auto" = "auto"
): Promise<CloudinaryUploadResult> {
  const timestamp = Math.round(Date.now() / 1000);

  // Build the params string — must be alphabetically sorted
  const paramsToSign = `folder=${folder}&timestamp=${timestamp}`;
  const signature = crypto
    .createHash("sha1")
    .update(paramsToSign + API_SECRET)
    .digest("hex");

  const formData = new FormData();
  // Extract a clean ArrayBuffer slice from the Node Buffer for Blob compatibility
  const arrayBuf = fileBuffer.buffer.slice(
    fileBuffer.byteOffset,
    fileBuffer.byteOffset + fileBuffer.byteLength
  ) as ArrayBuffer;
  const blob = new Blob([arrayBuf]);
  formData.append("file", blob, filename);
  formData.append("api_key",   API_KEY);
  formData.append("timestamp", timestamp.toString());
  formData.append("signature", signature);
  formData.append("folder",    folder);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/${resourceType}/upload`,
    { method: "POST", body: formData }
  );

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message ?? "Cloudinary upload failed");
  }

  return {
    url:          data.url          ?? "",
    secureUrl:    data.secure_url   ?? "",
    publicId:     data.public_id    ?? "",
    width:        data.width,
    height:       data.height,
    format:       data.format       ?? "",
    resourceType: data.resource_type ?? resourceType,
    bytes:        data.bytes        ?? 0,
  };
}

/**
 * Derive the Cloudinary resource type from a file extension.
 * Defaults to "auto" which lets Cloudinary decide.
 */
export function getResourceType(filename: string): "image" | "raw" | "video" | "auto" {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  const imageExts  = ["jpg", "jpeg", "png", "gif", "webp", "svg", "avif", "bmp", "tiff"];
  const videoExts  = ["mp4", "mov", "avi", "webm", "mkv"];
  const raw3DExts  = ["glb", "gltf", "obj", "fbx", "stl", "dae", "3ds"];
  const rawDocExts = ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "zip"];

  if (imageExts.includes(ext))  return "image";
  if (videoExts.includes(ext))  return "video";
  if (raw3DExts.includes(ext))  return "raw";
  if (rawDocExts.includes(ext)) return "raw";
  return "auto";
}

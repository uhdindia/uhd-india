"use client";

import { useRef, useState } from "react";
import { getSupabase } from "@/lib/supabase/client";

interface ImageUploadProps {
  /** Called with the Cloudinary URL after a successful upload */
  onUpload: (url: string) => void;
  /** Current image URL to show as preview */
  value?: string;
  /** Cloudinary sub-folder, e.g. "portfolio", "team", "brand" */
  folder?: string;
  /** Accept string for the file input (default: images + 3D) */
  accept?: string;
  /** Show label */
  label?: string;
  /** Additional className for the root container */
  className?: string;
  /** Disabled state */
  disabled?: boolean;
  /** Whether to show a square tile preview (true) or a rounded avatar (false) */
  tilePreview?: boolean;
}

export default function ImageUpload({
  onUpload,
  value,
  folder   = "general",
  accept   = "image/*,.glb,.gltf,.obj",
  label    = "Upload image",
  className = "",
  disabled  = false,
  tilePreview = false,
}: ImageUploadProps) {
  const inputRef            = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError]         = useState("");

  async function handleFile(file: File) {
    if (!file) return;
    setError("");
    setUploading(true);

    try {
      // Get Supabase access token for the Authorization header
      const supabase = getSupabase();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      if (!token) {
        setError("Not authenticated — please log in again.");
        setUploading(false);
        return;
      }

      const body = new FormData();
      body.append("file",   file);
      body.append("folder", folder);

      const res = await fetch("/api/upload", {
        method:  "POST",
        headers: { Authorization: `Bearer ${token}` },
        body,
      });

      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Upload failed");
        return;
      }

      onUpload(json.url as string);
    } catch (err) {
      console.error("[ImageUpload]", err);
      setError("Upload failed — please try again.");
    } finally {
      setUploading(false);
    }
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    // Reset input so the same file can be re-selected
    e.target.value = "";
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
  }

  const isImage = value && /\.(jpg|jpeg|png|gif|webp|svg|avif)$/i.test(value);
  const is3D    = value && /\.(glb|gltf|obj)$/i.test(value);

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label && (
        <label className="text-[12px] font-[600] uppercase tracking-wide" style={{ color: "var(--fg-400)" }}>
          {label}
        </label>
      )}

      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        onClick={() => !disabled && !uploading && inputRef.current?.click()}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onKeyDown={(e) => e.key === "Enter" && inputRef.current?.click()}
        className={`relative flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed transition-all cursor-pointer select-none ${
          disabled ? "opacity-50 cursor-not-allowed" : "hover:border-[var(--brand)]"
        }`}
        style={{
          minHeight: tilePreview ? "160px" : "96px",
          borderColor: "var(--glass-border-in)",
          background:  "var(--glass)",
          overflow:    "hidden",
        }}
      >
        {/* Preview */}
        {value && (isImage || is3D) && (
          <>
            {isImage && (
              <img
                src={value}
                alt="preview"
                className="absolute inset-0 w-full h-full object-cover rounded-xl"
                style={{ opacity: uploading ? 0.4 : 1 }}
              />
            )}
            {is3D && (
              <div
                className="absolute inset-0 flex flex-col items-center justify-center gap-1"
                style={{ background: "var(--glass)" }}
              >
                <span className="text-2xl">🧊</span>
                <span className="text-[11px] font-[600]" style={{ color: "var(--fg-700)" }}>
                  3D model uploaded
                </span>
              </div>
            )}
          </>
        )}

        {/* Upload state overlay */}
        {uploading ? (
          <div className="relative z-10 flex flex-col items-center gap-1">
            <div
              className="h-5 w-5 rounded-full border-2 border-transparent animate-spin"
              style={{ borderTopColor: "var(--brand)", borderRightColor: "var(--brand-border)" }}
            />
            <span className="text-[11px]" style={{ color: "var(--fg-500)" }}>Uploading…</span>
          </div>
        ) : !value ? (
          <div className="relative z-10 flex flex-col items-center gap-1 py-4">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--fg-300)" }}>
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
              <polyline points="17 8 12 3 7 8"/>
              <line x1="12" y1="3" x2="12" y2="15"/>
            </svg>
            <span className="text-[12px] font-[500]" style={{ color: "var(--fg-400)" }}>
              Click or drag to upload
            </span>
            <span className="text-[10px]" style={{ color: "var(--fg-300)" }}>
              Max 20 MB
            </span>
          </div>
        ) : (
          /* Show "Change" overlay when value exists */
          <div
            className="absolute inset-0 z-10 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity rounded-xl"
            style={{ background: "rgba(0,0,0,0.45)" }}
          >
            <span className="text-[12px] font-[700] text-white">Change</span>
          </div>
        )}
      </div>

      {/* Error */}
      {error && (
        <p className="text-[11px] font-[500]" style={{ color: "var(--red)" }}>
          {error}
        </p>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={handleChange}
        disabled={disabled || uploading}
      />
    </div>
  );
}

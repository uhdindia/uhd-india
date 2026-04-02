"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import type { PortfolioProject } from "@/types/website";

interface PortfolioCardProps {
    project: PortfolioProject;
    index: number;
}

/** Convert a standard YouTube watch URL to an embed URL */
function toYoutubeEmbed(url: string): string {
    if (!url) return "";
    // Already an embed URL
    if (url.includes("youtube.com/embed/")) return url;
    // youtu.be/ID
    const shortMatch = url.match(/youtu\.be\/([^?&]+)/);
    if (shortMatch) return `https://www.youtube.com/embed/${shortMatch[1]}`;
    // youtube.com/watch?v=ID
    const watchMatch = url.match(/[?&]v=([^&]+)/);
    if (watchMatch) return `https://www.youtube.com/embed/${watchMatch[1]}`;
    return url;
}

export default function PortfolioCard({ project, index }: PortfolioCardProps) {
    const [view, setView] = useState<"after" | "before">("after");

    const imageStyle = project.imageStyle || "single";
    const isComparison = imageStyle === "before_after";
    const hasBeforeAndAfter = project.beforeImageUrl && project.afterImageUrl;

    const displayImage = isComparison
        ? (view === "after"
            ? (project.afterImageUrl || project.beforeImageUrl)
            : (project.beforeImageUrl || project.afterImageUrl))
        : (project.afterImageUrl || project.beforeImageUrl);

    const hasImage    = !!displayImage;
    const hasYoutube  = !!project.youtubeUrl;
    const has3D       = !!project.modelUrl;

    return (
        <div
            className="group relative overflow-hidden rounded-3xl bg-white shadow-lg transition-all duration-500 hover:shadow-2xl hover:-translate-y-2 border border-gray-100"
            style={{ animationDelay: `${index * 100}ms` }}
        >
            <div className="aspect-[4/3] overflow-hidden relative bg-gray-100">

                {/* ── Image (default) ─────────────────────────────── */}
                {hasImage && !hasYoutube && !has3D && (
                    <>
                        <img
                            src={displayImage!}
                            alt={project.title}
                            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                        />
                        {isComparison && hasBeforeAndAfter && (
                            <div className="absolute bottom-4 right-4 flex bg-black/50 backdrop-blur-md rounded-full p-1 z-10">
                                <button
                                    className={`px-3 py-1 text-xs font-bold rounded-full transition-all duration-300 ${view === "before" ? "bg-white text-black shadow-sm" : "text-white hover:text-gray-200"}`}
                                    onClick={(e) => { e.preventDefault(); setView("before"); }}
                                >
                                    Before
                                </button>
                                <button
                                    className={`px-3 py-1 text-xs font-bold rounded-full transition-all duration-300 ${view === "after" ? "bg-white text-black shadow-sm" : "text-white hover:text-gray-200"}`}
                                    onClick={(e) => { e.preventDefault(); setView("after"); }}
                                >
                                    After
                                </button>
                            </div>
                        )}
                    </>
                )}

                {/* ── YouTube embed ───────────────────────────────── */}
                {hasYoutube && (
                    <iframe
                        src={toYoutubeEmbed(project.youtubeUrl!)}
                        title={project.title}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        className="w-full h-full"
                        loading="lazy"
                    />
                )}

                {/* ── 3D model viewer ─────────────────────────────── */}
                {has3D && !hasYoutube && (
                    /* @ts-expect-error — model-viewer is a web component, not in @types */
                    <model-viewer
                        src={project.modelUrl}
                        alt={project.title}
                        auto-rotate
                        camera-controls
                        shadow-intensity="1"
                        style={{ width: "100%", height: "100%", background: "#f3f4f6" }}
                    />
                )}

                {/* ── Fallback (no media) ─────────────────────────── */}
                {!hasImage && !hasYoutube && !has3D && (
                    <div className="w-full h-full flex items-center justify-center">
                        <span className="text-5xl text-gray-300">🏠</span>
                    </div>
                )}

                <div className="absolute top-4 left-4 z-10">
                    <Badge variant="secondary" className="bg-white/90 backdrop-blur-sm text-black font-semibold shadow-sm hover:bg-white uppercase tracking-wider text-[10px] px-2 py-0.5">
                        {project.category}
                    </Badge>
                </div>

                {/* Media type badge */}
                {(hasYoutube || has3D) && (
                    <div className="absolute top-4 right-4 z-10">
                        <Badge className="bg-black/60 text-white text-[10px] backdrop-blur-sm">
                            {hasYoutube ? "▶ Video" : "🧊 3D"}
                        </Badge>
                    </div>
                )}
            </div>

            <div className="p-6">
                <div className="flex items-center gap-2 text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">
                    <span>{project.location}</span>
                </div>
                <h3 className="text-xl font-bold mb-2 group-hover:text-gray-700 transition-colors">
                    {project.title}
                </h3>
                <p className="text-gray-600 text-sm line-clamp-2 leading-relaxed">
                    {project.description}
                </p>
            </div>
        </div>
    );
}

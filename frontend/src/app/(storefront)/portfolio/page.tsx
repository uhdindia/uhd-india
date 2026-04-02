"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Loader2, X } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import type { PortfolioProject, ThemeConfig } from "@/types/website";

const GOLD = "#C5A46D";
const DARK = "#1C1209";
const IVORY = "#F5F1E8";
const BORDER = "#E5E0D8";

const fadeUp = {
    initial: { opacity: 0, y: 30 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true },
    transition: { duration: 0.6, ease: "easeOut" as const }
};

export default function PortfolioPage() {

    const [loading, setLoading] = useState(true);
    const [projects, setProjects] = useState<PortfolioProject[]>([]);
    const [theme, setTheme] = useState<ThemeConfig | null>(null);
    const [selectedCategory, setSelectedCategory] = useState<"all" | "residential" | "commercial">("all");
    const [selectedProject, setSelectedProject] = useState<PortfolioProject | null>(null);

    useEffect(() => {
        let isMounted = true;
        const loadData = async () => {
            try {
                const supabase = getSupabase();
                const [configRes, portfolioRes] = await Promise.all([
                    supabase.from("website_config").select("theme").eq("id", "main").single(),
                    supabase.from("portfolio").select("id,title,category,description,before_image_url,after_image_url,image_style,location,show_on_homepage,sort_order,youtube_url,model_url").order("sort_order"),
                ]);
                if (!isMounted) return;
                if (configRes.data?.theme) setTheme(configRes.data.theme as ThemeConfig);
                if (portfolioRes.data) {
                    setProjects(portfolioRes.data.map((p: any) => ({
                        id: p.id, title: p.title, category: p.category, description: p.description,
                        beforeImageUrl: p.before_image_url, afterImageUrl: p.after_image_url,
                        imageStyle: p.image_style, location: p.location,
                        showOnHomepage: p.show_on_homepage, order: p.sort_order,
                        youtubeUrl: p.youtube_url, modelUrl: p.model_url,
                    })));
                }
                if (isMounted) setLoading(false);
            } catch (error) {
                console.error("Error loading portfolio:", error);
                if (isMounted) setLoading(false);
            }
        };
        loadData();
        return () => { isMounted = false; };
    }, []);

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[60vh]" style={{ backgroundColor: IVORY }}>
                <Loader2 className="h-8 w-8 animate-spin" style={{ color: GOLD }} />
            </div>
        );
    }

    const filteredProjects = selectedCategory === "all"
        ? projects
        : projects.filter((p) => p.category === selectedCategory);

    const filterButtons: { label: string; value: "all" | "residential" | "commercial" }[] = [
        { label: "All Projects", value: "all" },
        { label: "Residential", value: "residential" },
        { label: "Commercial", value: "commercial" },
    ];

    return (
        <div className="flex flex-col" style={{ backgroundColor: IVORY }}>
            {/* Hero Banner */}
            <section className="py-24 text-center relative overflow-hidden" style={{ backgroundColor: DARK }}>
                <div className="absolute inset-0 opacity-5 pointer-events-none" style={{
                    backgroundImage: "radial-gradient(circle at 70% 50%, #C5A46D 0%, transparent 60%)"
                }} />
                <div className="container mx-auto px-6 relative z-10">
                    <motion.div {...fadeUp}>
                        <span className="text-xs font-semibold tracking-[0.25em] uppercase mb-6 block" style={{ color: GOLD, fontFamily: "'Inter', sans-serif" }}>
                            Our Work
                        </span>
                        <h1 className="text-5xl md:text-6xl font-bold text-white" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
                            Our Portfolio
                        </h1>
                        <div className="h-0.5 w-16 mx-auto mt-6" style={{ backgroundColor: GOLD }} />
                        <p className="text-gray-400 text-lg max-w-2xl mx-auto mt-6" style={{ fontFamily: "'Inter', sans-serif" }}>
                            Explore our collection of stunning interior design projects
                        </p>
                    </motion.div>
                </div>
            </section>

            {/* Filter Bar */}
            <section className="container mx-auto px-6 md:px-12 py-10">
                <div className="flex justify-center gap-3">
                    {filterButtons.map((btn) => (
                        <button
                            key={btn.value}
                            onClick={() => setSelectedCategory(btn.value)}
                            className="px-6 py-2.5 rounded-full text-sm font-semibold border-2 transition-all duration-300"
                            style={{
                                backgroundColor: selectedCategory === btn.value ? GOLD : "transparent",
                                borderColor: selectedCategory === btn.value ? GOLD : BORDER,
                                color: selectedCategory === btn.value ? "#fff" : "#6B6560",
                                fontFamily: "'Inter', sans-serif"
                            }}
                        >
                            {btn.label}
                        </button>
                    ))}
                </div>
            </section>

            {/* Projects Grid */}
            <section className="container mx-auto px-6 md:px-12 pb-28">
                {filteredProjects.length === 0 ? (
                    <div className="text-center py-24">
                        <p className="text-lg" style={{ color: "#6B6560", fontFamily: "'Inter', sans-serif" }}>No projects found in this category.</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-7xl mx-auto">
                        {filteredProjects.map((project, index) => (
                            <motion.div
                                key={project.id}
                                initial={{ opacity: 0, y: 30 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                viewport={{ once: true }}
                                transition={{ duration: 0.5, delay: (index % 3) * 0.1 }}
                                className="group cursor-pointer relative overflow-hidden rounded-2xl bg-gray-100"
                                style={{ height: "320px" }}
                                onClick={() => setSelectedProject(project)}
                            >
                                {(project.afterImageUrl || project.beforeImageUrl) && (
                                    <img
                                        src={project.afterImageUrl || project.beforeImageUrl}
                                        alt={project.title}
                                        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                                    />
                                )}
                                {/* Bottom gradient always present */}
                                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent opacity-70 group-hover:opacity-90 transition-opacity duration-300" />

                                {/* Info — slides up on hover */}
                                <div className="absolute bottom-0 left-0 right-0 p-6 translate-y-2 group-hover:translate-y-0 transition-transform duration-300">
                                    <p className="text-xs font-semibold uppercase tracking-wider mb-1" style={{ color: GOLD, fontFamily: "'Inter', sans-serif" }}>
                                        {project.category === "residential" ? "Residential" : "Commercial"} · {project.location}
                                    </p>
                                    <h3 className="text-xl font-bold text-white" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
                                        {project.title}
                                    </h3>
                                    <p className="text-sm text-gray-300 mt-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300 line-clamp-2" style={{ fontFamily: "'Inter', sans-serif" }}>
                                        {project.description}
                                    </p>
                                </div>
                            </motion.div>
                        ))}
                    </div>
                )}
            </section>

            {/* Project Modal */}
            <AnimatePresence>
                {selectedProject && (
                    <motion.div
                        className="fixed inset-0 z-50 flex items-center justify-center p-4"
                        style={{ backgroundColor: "rgba(0,0,0,0.75)" }}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setSelectedProject(null)}
                    >
                        <motion.div
                            className="bg-white rounded-3xl w-full max-w-4xl max-h-[90vh] overflow-y-auto"
                            initial={{ scale: 0.95, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.95, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* Image */}
                            {(!selectedProject.imageStyle || selectedProject.imageStyle === 'single') ? (
                                <div className="w-full h-[50vh] overflow-hidden rounded-t-3xl">
                                    <img
                                        src={selectedProject.afterImageUrl || selectedProject.beforeImageUrl}
                                        alt={selectedProject.title}
                                        className="w-full h-full object-cover"
                                    />
                                </div>
                            ) : (
                                <div className="grid md:grid-cols-2 gap-1 rounded-t-3xl overflow-hidden">
                                    {selectedProject.beforeImageUrl && (
                                        <div className="relative h-80">
                                            <img src={selectedProject.beforeImageUrl} alt="Before" className="w-full h-full object-cover" />
                                            <div className="absolute top-4 left-4 px-3 py-1 rounded-full text-xs font-semibold text-white" style={{ backgroundColor: "#1A1A1A88" }}>Before</div>
                                        </div>
                                    )}
                                    {selectedProject.afterImageUrl && (
                                        <div className="relative h-80">
                                            <img src={selectedProject.afterImageUrl} alt="After" className="w-full h-full object-cover" />
                                            <div className="absolute top-4 right-4 px-3 py-1 rounded-full text-xs font-semibold text-white" style={{ backgroundColor: GOLD + "CC" }}>After</div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Content */}
                            <div className="p-8" style={{ backgroundColor: IVORY }}>
                                <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: GOLD, fontFamily: "'Inter', sans-serif" }}>
                                    {selectedProject.category === "residential" ? "Residential" : "Commercial"} · {selectedProject.location}
                                </p>
                                <h2 className="text-3xl font-bold mb-4" style={{ fontFamily: "'Playfair Display', Georgia, serif", color: "#1A1A1A" }}>
                                    {selectedProject.title}
                                </h2>
                                <p className="leading-relaxed mb-8" style={{ color: "#6B6560", fontFamily: "'Inter', sans-serif" }}>
                                    {selectedProject.description}
                                </p>
                                <button
                                    onClick={() => setSelectedProject(null)}
                                    className="flex items-center gap-2 px-6 py-3 rounded-full border-2 text-sm font-semibold transition-all hover:text-white"
                                    style={{ borderColor: GOLD, color: GOLD, fontFamily: "'Inter', sans-serif" }}
                                    onMouseEnter={e => { e.currentTarget.style.backgroundColor = GOLD; e.currentTarget.style.color = "#fff"; }}
                                    onMouseLeave={e => { e.currentTarget.style.backgroundColor = "transparent"; e.currentTarget.style.color = GOLD; }}
                                >
                                    <X className="h-4 w-4" /> Close
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

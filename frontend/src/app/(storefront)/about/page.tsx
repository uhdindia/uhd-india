"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Loader2, Target, Eye, ArrowRight } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import type { AboutUsContent, ThemeConfig, TeamMember } from "@/types/website";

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

export default function AboutPage() {

    const [loading, setLoading] = useState(true);
    const [aboutContent, setAboutContent] = useState<AboutUsContent | null>(null);
    const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
    const [theme, setTheme] = useState<ThemeConfig | null>(null);

    useEffect(() => {
        let isMounted = true;
        const loadData = async () => {
            try {
                const supabase = getSupabase();
                const { data: cfg } = await supabase
                    .from("website_config")
                    .select("brand,theme,pages")
                    .eq("id", "main")
                    .single();
                if (isMounted) {
                    setTheme((cfg?.theme ?? {}) as ThemeConfig);
                    setAboutContent((cfg?.pages?.about ?? {}) as AboutUsContent);
                    setTeamMembers([]);
                }
            } catch (error) {
                console.error("Error loading about page:", error);
            } finally {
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

    const services = [
        "Architecture", "Interior Design", "3D Elevation", "House Planning",
        "Renovation", "Construction", "Floor Plan", "Landscaping", "Walkthrough", "Structure Drawing"
    ];

    return (
        <div className="flex flex-col" style={{ backgroundColor: IVORY }}>
            {/* Hero Banner */}
            <section className="py-24 text-center relative overflow-hidden" style={{ backgroundColor: DARK }}>
                <div className="absolute inset-0 opacity-5 pointer-events-none" style={{
                    backgroundImage: "radial-gradient(circle at 30% 50%, #C5A46D 0%, transparent 60%)"
                }} />
                <div className="container mx-auto px-6 relative z-10">
                    <motion.div {...fadeUp}>
                        <span className="text-xs font-semibold tracking-[0.25em] uppercase mb-6 block" style={{ color: GOLD, fontFamily: "'Inter', sans-serif" }}>
                            Our Story
                        </span>
                        <h1 className="text-5xl md:text-6xl font-bold text-white" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
                            {aboutContent?.mainHeading || "About Urban House Design"}
                        </h1>
                        <div className="h-0.5 w-16 mx-auto mt-6" style={{ backgroundColor: GOLD }} />
                    </motion.div>
                </div>
            </section>

            {/* Story Section */}
            <section className="py-28" style={{ backgroundColor: "#FFFFFF" }}>
                <div className="container mx-auto px-6 md:px-12">
                    <div className="grid md:grid-cols-2 gap-16 items-center max-w-6xl mx-auto">
                        <motion.div {...fadeUp} className="space-y-6">
                            <span className="text-xs font-semibold tracking-[0.25em] uppercase block" style={{ color: GOLD, fontFamily: "'Inter', sans-serif" }}>
                                Who We Are
                            </span>
                            <h2 className="text-3xl md:text-4xl font-bold leading-snug" style={{ fontFamily: "'Playfair Display', Georgia, serif", color: "#1A1A1A" }}>
                                Crafting Spaces Since 2019
                            </h2>
                            <div className="h-0.5 w-12" style={{ backgroundColor: GOLD }} />
                            <p className="text-base leading-relaxed whitespace-pre-line" style={{ color: "#6B6560", fontFamily: "'Inter', sans-serif" }}>
                                {aboutContent?.companyStory || "Urban House Design is a premier architecture and interior design firm based in Indore, Madhya Pradesh. We bring together a passionate team of architects, interior designers, and 3D visualization experts to deliver end-to-end design solutions.\n\nFrom house planning to turnkey execution, we handle every aspect of your project with precision, transparency, and an unwavering commitment to quality. Our portfolio spans residential homes, luxury apartments, and commercial spaces across India."}
                            </p>
                        </motion.div>
                        <motion.div {...fadeUp} transition={{ duration: 0.7, delay: 0.15 }} className="relative h-[480px] rounded-3xl overflow-hidden shadow-xl">
                            <img
                                src="https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?auto=format&fit=crop&w=1200&q=80"
                                alt="Urban House Design Studio"
                                className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent pointer-events-none" />
                        </motion.div>
                    </div>
                </div>
            </section>

            {/* Stats */}
            {((aboutContent?.yearsExperience && aboutContent.yearsExperience > 0) || (aboutContent?.projectsCompleted && aboutContent.projectsCompleted > 0) || true) && (
                <section style={{ backgroundColor: DARK }} className="py-16">
                    <div className="container mx-auto px-6 md:px-12">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-center max-w-4xl mx-auto">
                            {[
                                { num: `${aboutContent?.yearsExperience || 5}+`, label: "Years Experience" },
                                { num: `${aboutContent?.projectsCompleted || 200}+`, label: "Projects Completed" },
                                { num: "50+", label: "Cities Served" },
                                { num: "500+", label: "Happy Clients" },
                            ].map((stat, i) => (
                                <motion.div key={i} {...fadeUp} transition={{ duration: 0.5, delay: i * 0.1 }} className="space-y-2">
                                    <div className="text-4xl font-bold" style={{ fontFamily: "'Playfair Display', Georgia, serif", color: GOLD }}>
                                        {stat.num}
                                    </div>
                                    <div className="text-xs font-medium uppercase tracking-wider" style={{ color: "#A89880", fontFamily: "'Inter', sans-serif" }}>
                                        {stat.label}
                                    </div>
                                </motion.div>
                            ))}
                        </div>
                    </div>
                </section>
            )}

            {/* Vision + Mission */}
            {(aboutContent?.vision || aboutContent?.mission) && (
                <section className="py-28" style={{ backgroundColor: IVORY }}>
                    <div className="container mx-auto px-6 md:px-12">
                        <motion.div {...fadeUp} className="text-center mb-16">
                            <span className="text-xs font-semibold tracking-[0.25em] uppercase mb-4 block" style={{ color: GOLD, fontFamily: "'Inter', sans-serif" }}>Our Purpose</span>
                            <h2 className="text-4xl font-bold" style={{ fontFamily: "'Playfair Display', Georgia, serif", color: "#1A1A1A" }}>
                                Vision &amp; Mission
                            </h2>
                            <div className="h-0.5 w-16 mx-auto mt-5" style={{ backgroundColor: GOLD }} />
                        </motion.div>
                        <div className="grid md:grid-cols-2 gap-8 max-w-5xl mx-auto">
                            {aboutContent?.vision && (
                                <motion.div {...fadeUp} className="bg-white p-10 rounded-2xl border" style={{ borderColor: BORDER }}>
                                    <div className="h-14 w-14 rounded-xl flex items-center justify-center mb-6" style={{ backgroundColor: `${GOLD}18` }}>
                                        <Eye className="h-7 w-7" style={{ color: GOLD }} />
                                    </div>
                                    <h3 className="text-2xl font-bold mb-4" style={{ fontFamily: "'Playfair Display', Georgia, serif", color: "#1A1A1A" }}>Our Vision</h3>
                                    <p className="leading-relaxed" style={{ color: "#6B6560", fontFamily: "'Inter', sans-serif" }}>{aboutContent.vision}</p>
                                </motion.div>
                            )}
                            {aboutContent?.mission && (
                                <motion.div {...fadeUp} transition={{ duration: 0.6, delay: 0.1 }} className="bg-white p-10 rounded-2xl border" style={{ borderColor: BORDER }}>
                                    <div className="h-14 w-14 rounded-xl flex items-center justify-center mb-6" style={{ backgroundColor: `${GOLD}18` }}>
                                        <Target className="h-7 w-7" style={{ color: GOLD }} />
                                    </div>
                                    <h3 className="text-2xl font-bold mb-4" style={{ fontFamily: "'Playfair Display', Georgia, serif", color: "#1A1A1A" }}>Our Mission</h3>
                                    <p className="leading-relaxed" style={{ color: "#6B6560", fontFamily: "'Inter', sans-serif" }}>{aboutContent.mission}</p>
                                </motion.div>
                            )}
                        </div>
                    </div>
                </section>
            )}

            {/* Services Pills */}
            <section className="py-24" style={{ backgroundColor: "#FFFFFF" }}>
                <div className="container mx-auto px-6 md:px-12">
                    <motion.div {...fadeUp} className="text-center mb-12">
                        <span className="text-xs font-semibold tracking-[0.25em] uppercase mb-4 block" style={{ color: GOLD, fontFamily: "'Inter', sans-serif" }}>What We Offer</span>
                        <h2 className="text-4xl font-bold" style={{ fontFamily: "'Playfair Display', Georgia, serif", color: "#1A1A1A" }}>Services We Offer</h2>
                        <div className="h-0.5 w-16 mx-auto mt-5" style={{ backgroundColor: GOLD }} />
                    </motion.div>
                    <motion.div {...fadeUp} className="flex flex-wrap gap-3 justify-center max-w-3xl mx-auto">
                        {services.map((s) => (
                            <span
                                key={s}
                                className="px-5 py-2 rounded-full text-sm font-medium border transition-colors hover:text-white cursor-default"
                                style={{ borderColor: GOLD, color: GOLD_DARK, fontFamily: "'Inter', sans-serif" }}
                                onMouseEnter={e => { e.currentTarget.style.backgroundColor = GOLD; e.currentTarget.style.color = "#fff"; }}
                                onMouseLeave={e => { e.currentTarget.style.backgroundColor = "transparent"; e.currentTarget.style.color = GOLD_DARK; }}
                            >
                                {s}
                            </span>
                        ))}
                    </motion.div>
                </div>
            </section>

            {/* Team Section */}
            {teamMembers.length > 0 && (
                <section className="py-28" style={{ backgroundColor: IVORY }}>
                    <div className="container mx-auto px-6 md:px-12">
                        <motion.div {...fadeUp} className="text-center mb-16">
                            <h2 className="text-4xl font-bold" style={{ fontFamily: "'Playfair Display', Georgia, serif", color: "#1A1A1A" }}>Meet Our Team</h2>
                            <div className="h-0.5 w-16 mx-auto mt-5" style={{ backgroundColor: GOLD }} />
                        </motion.div>
                        <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
                            {teamMembers.map((member) => (
                                <motion.div key={member.id} {...fadeUp} className="bg-white rounded-2xl overflow-hidden shadow-sm border" style={{ borderColor: BORDER }}>
                                    <div className="h-72 overflow-hidden">
                                        {member.imageUrl ? (
                                            <img src={member.imageUrl} alt={member.name} className="w-full h-full object-cover hover:scale-105 transition-transform duration-500" />
                                        ) : (
                                            <div className="w-full h-full flex items-center justify-center" style={{ backgroundColor: `${GOLD}18` }}>
                                                <span className="text-5xl font-bold" style={{ color: GOLD, fontFamily: "'Playfair Display', Georgia, serif" }}>
                                                    {member.name.charAt(0).toUpperCase()}
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                    <div className="p-6">
                                        <h3 className="text-xl font-bold mb-1" style={{ fontFamily: "'Playfair Display', Georgia, serif", color: "#1A1A1A" }}>{member.name}</h3>
                                        <div className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: GOLD, fontFamily: "'Inter', sans-serif" }}>{member.role}</div>
                                        <p className="text-sm leading-relaxed" style={{ color: "#6B6560", fontFamily: "'Inter', sans-serif" }}>{member.bio}</p>
                                    </div>
                                </motion.div>
                            ))}
                        </div>
                    </div>
                </section>
            )}

            {/* CTA */}
            <section className="py-24 text-center" style={{ backgroundColor: DARK }}>
                <div className="container mx-auto px-6">
                    <motion.div {...fadeUp} className="space-y-6 max-w-2xl mx-auto">
                        <h2 className="text-4xl font-bold" style={{ fontFamily: "'Playfair Display', Georgia, serif", color: GOLD }}>
                            Ready to Start Your Project?
                        </h2>
                        <p style={{ color: "#A89880", fontFamily: "'Inter', sans-serif" }}>
                            Let our experts bring your vision to life with precision and elegance.
                        </p>
                        <Link href="/book-consultation">
                            <button
                                className="inline-flex items-center gap-2 px-10 py-4 rounded-full font-semibold text-white transition-all hover:opacity-90 hover:scale-105"
                                style={{ backgroundColor: GOLD, fontFamily: "'Inter', sans-serif" }}
                            >
                                Start Your Project <ArrowRight className="h-4 w-4" />
                            </button>
                        </Link>
                    </motion.div>
                </div>
            </section>
        </div>
    );
}

const GOLD_DARK = "#A8895A";

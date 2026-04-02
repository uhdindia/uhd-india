"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
    Loader2,
    CheckCircle,
    Mail,
    Phone,
    Layout,
    Layers,
    Home,
    PencilRuler,
    Palette,
    Armchair,
    DoorOpen,
    Lightbulb,
    ArrowRight,
    Building2,
    Sofa,
    Star,
    Shield,
    Clock,
    Users
} from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import { COMPANY_ID } from "@/lib/constants";
import HeroSlider from "@/components/storefront/HeroSlider";
import TestimonialSlider from "@/components/storefront/TestimonialSlider";
import PortfolioCard from "@/components/storefront/PortfolioCard";
import { useScrollAnimation } from "@/hooks/useScrollAnimation";
import { DEFAULT_SECTION_LAYOUT } from "@/hooks/useWebsiteBuilder";
import type { HomePageContent, HomeSectionConfig, BrandConfig, ThemeConfig, PortfolioProject, Testimonial, ContactPageContent } from "@/types/website";

const GOLD = "#C5A46D";
const GOLD_DARK = "#A8895A";
const IVORY = "#F5F1E8";
const DARK = "#1C1209";
const BORDER = "#E5E0D8";

const fadeUp = {
    initial: { opacity: 0, y: 30 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true },
    transition: { duration: 0.6, ease: "easeOut" as const }
};

const staggerChildren = {
    initial: {},
    whileInView: {},
    viewport: { once: true },
    transition: { staggerChildren: 0.1 }
};

export default function StorefrontPage() {

    const [loading, setLoading] = useState(true);
    const [brand, setBrand] = useState<BrandConfig | null>(null);
    const [theme, setTheme] = useState<ThemeConfig | null>(null);
    const [homeContent, setHomeContent] = useState<HomePageContent | null>(null);
    const [portfolioProjects, setPortfolioProjects] = useState<PortfolioProject[]>([]);
    const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
    const [contactContent, setContactContent] = useState<ContactPageContent | null>(null);

    useScrollAnimation([loading]);

    useEffect(() => {
        let isMounted = true;
        const loadData = async () => {
            try {
                const supabase = getSupabase();
                const [configRes, portfolioRes, testimonialRes] = await Promise.all([
                    supabase.from("website_config").select("brand,theme,pages").eq("id", "main").single(),
                    supabase.from("portfolio").select("id,title,category,description,before_image_url,after_image_url,image_style,location,show_on_homepage,sort_order,youtube_url,model_url").eq("show_on_homepage", true).order("sort_order").limit(6),
                    supabase.from("testimonials").select("id,client_name,client_title,location,client_image_url,review_text,rating,show_on_homepage,sort_order").eq("show_on_homepage", true).order("sort_order").limit(6),
                ]);
                if (!isMounted) return;
                const cfg = configRes.data;
                if (cfg?.brand) setBrand(cfg.brand as BrandConfig);
                if (cfg?.theme) setTheme(cfg.theme as ThemeConfig);
                if (cfg?.pages?.home) setHomeContent(cfg.pages.home as HomePageContent);
                if (cfg?.pages?.contact) setContactContent(cfg.pages.contact as ContactPageContent);
                if (portfolioRes.data) {
                    setPortfolioProjects(portfolioRes.data.map((p: any) => ({
                        id: p.id, title: p.title, category: p.category, description: p.description,
                        beforeImageUrl: p.before_image_url, afterImageUrl: p.after_image_url,
                        imageStyle: p.image_style, location: p.location, showOnHomepage: p.show_on_homepage,
                        order: p.sort_order, youtubeUrl: p.youtube_url, modelUrl: p.model_url,
                    })));
                }
                if (testimonialRes.data) {
                    setTestimonials(testimonialRes.data.map((t: any) => ({
                        id: t.id, clientName: t.client_name, clientTitle: t.client_title,
                        location: t.location, clientImageUrl: t.client_image_url,
                        reviewText: t.review_text, rating: t.rating,
                        showOnHomepage: t.show_on_homepage, order: t.sort_order,
                    })));
                }
                if (isMounted) setLoading(false);
            } catch (error) {
                console.error("Error loading storefront data:", error);
                if (isMounted) setLoading(false);
            }
        };
        loadData();
        return () => { isMounted = false; };
    }, []);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen pt-20" style={{ backgroundColor: IVORY }}>
                <Loader2 className="h-10 w-10 animate-spin mb-4" style={{ color: GOLD }} />
                <p className="font-medium" style={{ color: "#6B6560", fontFamily: "'Inter', sans-serif" }}>Loading amazing spaces...</p>
            </div>
        );
    }

    const primaryColor = GOLD;
    const accentColor = GOLD;

    const displayPortfolio = portfolioProjects.length > 0 ? portfolioProjects : [
        { id: 'sample-1', title: 'Modern Minimalist Living', category: 'residential', description: 'A clean, bright living space.', location: 'Mumbai, India', afterImageUrl: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=800&q=80', order: 1 },
        { id: 'sample-2', title: 'Luxury Office Suite', category: 'commercial', description: 'Elegant workspace for productivity.', location: 'Bangalore, India', afterImageUrl: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=800&q=80', order: 2 },
        { id: 'sample-3', title: 'Warm Bedroom Retreat', category: 'residential', description: 'A cozy sanctuary with warm tones.', location: 'Indore, India', afterImageUrl: 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=800&q=80', order: 3 },
    ] as PortfolioProject[];

    const displayTestimonials = testimonials.length > 0 ? testimonials : [
        { id: 'sample-t1', clientName: 'Rishav Singh', clientTitle: 'Rewa, Madhya Pradesh', reviewText: "UrbanHouseDesign transformed my ideas into a beautiful, functional space. Their team was professional and attentive to every detail. I'm extremely happy with the final outcome.", rating: 5, order: 1 },
        { id: 'sample-t2', clientName: 'Lakshmi Narayan Meena', clientTitle: 'Alwar, Rajasthan', reviewText: "UrbanHouseDesign made my dream home a reality. Their designs, quality work, and professionalism truly impressed me. I'm very satisfied with the outcome. Highly recommended.", rating: 5, order: 2 },
    ] as Testimonial[];

    const getServiceIcon = (iconName: string) => {
        const props = { className: "h-7 w-7", style: { color: GOLD } };
        switch (iconName) {
            case 'Layout': return <Layout {...props} />;
            case 'Layers': return <Layers {...props} />;
            case 'Home': return <Home {...props} />;
            case 'PencilRuler': return <PencilRuler {...props} />;
            case 'Palette': return <Palette {...props} />;
            case 'Armchair': return <Armchair {...props} />;
            case 'DoorOpen': return <DoorOpen {...props} />;
            case 'Lightbulb': return <Lightbulb {...props} />;
            default: return <Layout {...props} />;
        }
    };

    const displayServices = (homeContent?.services && homeContent.services.length > 0)
        ? homeContent.services.map((s) => ({ ...s, icon: getServiceIcon(s.iconUrl) }))
        : [
            { id: 's1', title: 'Full Home Interior', description: 'Complete interior transformation from concept to handover, tailored to your lifestyle.', icon: <Sofa className="h-7 w-7" style={{ color: GOLD }} /> },
            { id: 's2', title: 'Modular Kitchen', description: 'Ergonomic and beautiful kitchen designs that maximize space and function.', icon: <Layers className="h-7 w-7" style={{ color: GOLD }} /> },
            { id: 's3', title: 'Commercial Spaces', description: 'Impactful office and commercial interiors that reflect your brand identity.', icon: <Building2 className="h-7 w-7" style={{ color: GOLD }} /> },
            { id: 's4', title: 'Architecture & Planning', description: 'End-to-end architecture services from house planning to construction drawings.', icon: <PencilRuler className="h-7 w-7" style={{ color: GOLD }} /> },
        ];

    const processSteps = [
        { num: "01", title: "Get Estimate", desc: "Share your space details and get a transparent cost estimate instantly." },
        { num: "02", title: "Consultation", desc: "Meet our design experts for an in-depth discussion of your vision." },
        { num: "03", title: "Design", desc: "We craft detailed 3D renders, floor plans, and material selections." },
        { num: "04", title: "Execution", desc: "Our team manages every detail of the on-site transformation." },
        { num: "05", title: "Handover", desc: "Your dream space is delivered — on time, on budget." },
    ];

    const whyUsItems = (homeContent?.whyChooseUs && homeContent.whyChooseUs.length > 0)
        ? homeContent.whyChooseUs.sort((a, b) => a.order - b.order)
        : [
            { id: 'w1', title: 'Transparent Pricing', description: 'No hidden costs. Every rupee is accounted for before we begin.', order: 0 },
            { id: 'w2', title: 'Real-Time Tracking', description: 'Track your project progress live through our client dashboard.', order: 1 },
            { id: 'w3', title: 'Dedicated Team', description: 'A personal project manager ensures your vision is executed flawlessly.', order: 2 },
        ];

    const sectionLayout: HomeSectionConfig[] =
        homeContent?.sectionLayout && homeContent.sectionLayout.length > 0
            ? [...homeContent.sectionLayout].sort((a, b) => a.order - b.order)
            : DEFAULT_SECTION_LAYOUT;

    const renderSection = (sectionId: string) => {
        switch (sectionId) {
            case "hero":
                return (
                    <div key="hero" id="hero">
                        <HeroSlider slides={homeContent?.heroSlides || []} primaryColor={primaryColor} tenantId={COMPANY_ID} />
                    </div>
                );

            case "services":
                return (
                    <section key="services" id="services" className="py-28" style={{ backgroundColor: IVORY }}>
                        <div className="container mx-auto px-6 md:px-12">
                            <motion.div {...fadeUp} className="text-center mb-16">
                                <span className="text-xs font-semibold tracking-[0.25em] uppercase mb-4 block" style={{ color: GOLD, fontFamily: "'Inter', sans-serif" }}>
                                    Our Services
                                </span>
                                <h2 className="text-4xl md:text-5xl font-bold" style={{ fontFamily: "'Playfair Display', Georgia, serif", color: "#1A1A1A" }}>
                                    We Focused On Modern<br />Architecture And Interior Design
                                </h2>
                                <div className="h-0.5 w-16 mx-auto mt-5" style={{ backgroundColor: GOLD }} />
                            </motion.div>

                            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6 max-w-7xl mx-auto">
                                {[
                                    {
                                        title: "Architecture",
                                        desc: "UrbanHouseDesign crafts innovative architectural designs that blend functionality, style, and sustainability.",
                                        icon: (
                                            <svg width="28" height="28" viewBox="0 0 64 64" fill="none"><rect x="8" y="36" width="28" height="22" stroke={GOLD} strokeWidth="2" fill="none"/><polygon points="8,36 22,16 36,36" stroke={GOLD} strokeWidth="2" fill="none"/><line x1="18" y1="58" x2="18" y2="46" stroke={GOLD} strokeWidth="2"/><line x1="26" y1="58" x2="26" y2="46" stroke={GOLD} strokeWidth="2"/><line x1="18" y1="46" x2="26" y2="46" stroke={GOLD} strokeWidth="2"/><line x1="36" y1="48" x2="56" y2="48" stroke={GOLD} strokeWidth="2"/><line x1="36" y1="54" x2="56" y2="54" stroke={GOLD} strokeWidth="2"/><line x1="44" y1="42" x2="44" y2="58" stroke={GOLD} strokeWidth="2"/><path d="M42 22 L54 10" stroke={GOLD} strokeWidth="2"/><circle cx="56" cy="8" r="4" stroke={GOLD} strokeWidth="2" fill="none"/></svg>
                                        ),
                                    },
                                    {
                                        title: "3D Elevation",
                                        desc: "UrbanHouseDesign brings visions to life with realistic and captivating 3D animation services.",
                                        icon: (
                                            <svg width="28" height="28" viewBox="0 0 64 64" fill="none"><rect x="6" y="14" width="52" height="36" rx="3" stroke={GOLD} strokeWidth="2" fill="none"/><line x1="6" y1="44" x2="58" y2="44" stroke={GOLD} strokeWidth="2"/><line x1="20" y1="50" x2="20" y2="56" stroke={GOLD} strokeWidth="2"/><line x1="44" y1="50" x2="44" y2="56" stroke={GOLD} strokeWidth="2"/><line x1="14" y1="56" x2="50" y2="56" stroke={GOLD} strokeWidth="2"/><polygon points="22,36 32,20 42,36" stroke={GOLD} strokeWidth="2" fill="none"/><rect x="26" y="28" width="12" height="8" stroke={GOLD} strokeWidth="1.5" fill="none"/></svg>
                                        ),
                                    },
                                    {
                                        title: "House Planning",
                                        desc: "UrbanHouseDesign offers smart and efficient house planning tailored to your lifestyle and needs.",
                                        icon: (
                                            <svg width="28" height="28" viewBox="0 0 64 64" fill="none"><rect x="6" y="6" width="52" height="52" stroke={GOLD} strokeWidth="2" fill="none"/><line x1="6" y1="26" x2="58" y2="26" stroke={GOLD} strokeWidth="2"/><line x1="32" y1="6" x2="32" y2="58" stroke={GOLD} strokeWidth="2"/><rect x="10" y="10" width="18" height="12" stroke={GOLD} strokeWidth="1.5" fill="none"/><rect x="36" y="10" width="18" height="12" stroke={GOLD} strokeWidth="1.5" fill="none"/><rect x="10" y="30" width="18" height="12" stroke={GOLD} strokeWidth="1.5" fill="none"/><rect x="36" y="30" width="18" height="24" stroke={GOLD} strokeWidth="1.5" fill="none"/><line x1="42" y1="44" x2="42" y2="54" stroke={GOLD} strokeWidth="1.5"/><line x1="36" y1="44" x2="54" y2="44" stroke={GOLD} strokeWidth="1.5"/></svg>
                                        ),
                                    },
                                    {
                                        title: "Interior Design",
                                        desc: "UrbanHouseDesign transforms spaces with modern, elegant, and personalized interior design solutions.",
                                        icon: (
                                            <svg width="28" height="28" viewBox="0 0 64 64" fill="none"><rect x="8" y="22" width="30" height="36" stroke={GOLD} strokeWidth="2" fill="none"/><line x1="8" y1="34" x2="38" y2="34" stroke={GOLD} strokeWidth="2"/><line x1="23" y1="34" x2="23" y2="58" stroke={GOLD} strokeWidth="2"/><path d="M38 30 Q50 20 56 32 Q50 44 38 38" stroke={GOLD} strokeWidth="2" fill="none"/><line x1="12" y1="26" x2="19" y2="26" stroke={GOLD} strokeWidth="1.5"/><line x1="12" y1="29" x2="19" y2="29" stroke={GOLD} strokeWidth="1.5"/></svg>
                                        ),
                                    },
                                    {
                                        title: "Renovation",
                                        desc: "UrbanHouseDesign revitalizes spaces with creative, high-quality renovation solutions for every style.",
                                        icon: (
                                            <svg width="28" height="28" viewBox="0 0 64 64" fill="none"><rect x="16" y="28" width="28" height="28" stroke={GOLD} strokeWidth="2" fill="none"/><polygon points="16,28 30,12 44,28" stroke={GOLD} strokeWidth="2" fill="none"/><line x1="10" y1="28" x2="50" y2="28" stroke={GOLD} strokeWidth="2"/><path d="M8 18 L14 12 L20 18" stroke={GOLD} strokeWidth="2" fill="none"/><line x1="14" y1="12" x2="14" y2="24" stroke={GOLD} strokeWidth="2"/><rect x="24" y="42" width="12" height="14" stroke={GOLD} strokeWidth="1.5" fill="none"/><line x1="30" y1="42" x2="30" y2="56" stroke={GOLD} strokeWidth="1.5"/></svg>
                                        ),
                                    },
                                    {
                                        title: "Construction",
                                        desc: "UrbanHouseDesign delivers reliable, end-to-end construction services with precision, quality, and expertise.",
                                        icon: (
                                            <svg width="28" height="28" viewBox="0 0 64 64" fill="none"><rect x="28" y="34" width="28" height="22" stroke={GOLD} strokeWidth="2" fill="none"/><rect x="32" y="38" width="8" height="8" stroke={GOLD} strokeWidth="1.5" fill="none"/><rect x="44" y="38" width="8" height="18" stroke={GOLD} strokeWidth="1.5" fill="none"/><line x1="28" y1="34" x2="28" y2="28" stroke={GOLD} strokeWidth="2"/><path d="M10 56 L18 34 L26 34" stroke={GOLD} strokeWidth="2" fill="none"/><circle cx="14" cy="30" r="4" stroke={GOLD} strokeWidth="2" fill="none"/><line x1="14" y1="26" x2="14" y2="18" stroke={GOLD} strokeWidth="2"/><line x1="10" y1="20" x2="18" y2="20" stroke={GOLD} strokeWidth="1.5"/></svg>
                                        ),
                                    },
                                ].map((service, idx) => (
                                    <motion.div
                                        key={service.title}
                                        {...fadeUp}
                                        transition={{ duration: 0.5, delay: idx * 0.1 }}
                                        whileHover={{ y: -6 }}
                                        className="bg-white p-5 md:p-8 rounded-2xl border cursor-default group"
                                        style={{ borderColor: BORDER }}
                                    >
                                        <div
                                            className="h-11 w-11 md:h-14 md:w-14 rounded-xl flex items-center justify-center mb-4 md:mb-6 transition-colors duration-300 group-hover:bg-[#C5A46D]/10"
                                            style={{ backgroundColor: "#F5F1E8" }}
                                        >
                                            {service.icon}
                                        </div>
                                        <h3 className="text-sm md:text-lg font-bold mb-2 md:mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif", color: "#1A1A1A" }}>
                                            {service.title}
                                        </h3>
                                        <p className="text-xs md:text-sm leading-relaxed line-clamp-3 md:line-clamp-none" style={{ color: "#6B6560", fontFamily: "'Inter', sans-serif" }}>
                                            {service.desc}
                                        </p>
                                        <div className="mt-5 h-0.5 w-0 group-hover:w-12 transition-all duration-500" style={{ backgroundColor: GOLD }} />
                                    </motion.div>
                                ))}
                            </div>
                        </div>
                    </section>
                );

            case "about":
                return (
                    <section key="about" id="about" style={{ backgroundColor: "#FFFFFF", padding: "80px 0" }}>
                        <style>{`
                            @keyframes ringRotate {
                                from { transform: rotate(0deg); }
                                to   { transform: rotate(360deg); }
                            }
                            @keyframes ringPulse {
                                0%,100% { opacity: 0.6; }
                                50%     { opacity: 1; }
                            }
                            @keyframes countUp {
                                from { opacity: 0; transform: translateY(12px); }
                                to   { opacity: 1; transform: translateY(0); }
                            }
                            .about-img-wrap:hover img { transform: scale(1.04); }
                            .about-img-wrap img { transition: transform 0.8s ease; }
                            .about-para-block {
                                border-left: 2px solid ${GOLD};
                                padding-left: 16px;
                                margin-bottom: 20px;
                            }
                            .about-para-label {
                                font-family: 'Inter', sans-serif;
                                font-size: 0.6rem;
                                letter-spacing: 0.3em;
                                text-transform: uppercase;
                                color: ${GOLD};
                                font-weight: 600;
                                margin-bottom: 6px;
                                display: block;
                            }
                            .about-para-text {
                                font-family: 'Inter', sans-serif;
                                font-size: 0.875rem;
                                line-height: 1.75;
                                color: #6B6560;
                            }
                            @media (max-width: 768px) {
                                .about-two-col { grid-template-columns: 1fr !important; }
                                .about-img-col { display: none !important; }
                            }
                        `}</style>

                        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 clamp(24px, 5vw, 80px)" }}>
                            <div className="about-two-col" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "clamp(40px, 6vw, 100px)", alignItems: "center" }}>

                                {/* ── LEFT: Text ── */}
                                <motion.div {...fadeUp}>
                                    <span style={{ fontFamily: "'Inter', sans-serif", fontSize: "0.62rem", letterSpacing: "0.35em", textTransform: "uppercase", color: GOLD, fontWeight: 600, display: "block", marginBottom: 20 }}>
                                        About Us
                                    </span>

                                    <h2 style={{
                                        fontFamily: "'Playfair Display', Georgia, serif",
                                        fontSize: "clamp(2.2rem, 4vw, 3.5rem)",
                                        fontWeight: 800,
                                        lineHeight: 1.12,
                                        color: "#1A1A1A",
                                        marginBottom: 28,
                                        letterSpacing: "-0.01em",
                                    }}>
                                        A Creative Architecture Agency<br />
                                        <em style={{ fontStyle: "italic", color: GOLD }}>For Your Dream Home</em>
                                    </h2>

                                    <div style={{ width: 48, height: 2, backgroundColor: GOLD, marginBottom: 36 }} />

                                    {/* Who We Are */}
                                    <div className="about-para-block">
                                        <span className="about-para-label">Who We Are</span>
                                        <p className="about-para-text">
                                            At UrbanHouseDesign, we are a creative architecture agency dedicated to turning your dream home into reality — blending aesthetics, practicality, and your unique vision into spaces that inspire comfort and elegance.
                                        </p>
                                    </div>

                                    {/* What We Do */}
                                    <div className="about-para-block">
                                        <span className="about-para-label">What We Do</span>
                                        <p className="about-para-text">
                                            We combine innovation with a deep understanding of functional living — from conceptual planning to the final structure — ensuring every detail is thoughtfully executed for timeless, beautiful results.
                                        </p>
                                    </div>

                                    {/* Our Vision */}
                                    <div className="about-para-block" style={{ marginBottom: 36 }}>
                                        <span className="about-para-label">Our Vision</span>
                                        <p className="about-para-text">
                                            To redefine urban living by delivering cutting-edge, high-speed design solutions that shape cities with homes of the future — powered by technology, expertise, and a relentless pursuit of quality.
                                        </p>
                                    </div>

                                    <Link href="/about">
                                        <button
                                            style={{
                                                display: "inline-flex",
                                                alignItems: "center",
                                                gap: 8,
                                                fontFamily: "'Inter', sans-serif",
                                                fontSize: "0.72rem",
                                                fontWeight: 600,
                                                letterSpacing: "0.15em",
                                                textTransform: "uppercase",
                                                color: "#1A1A1A",
                                                background: "transparent",
                                                border: "1px solid #1A1A1A",
                                                cursor: "pointer",
                                                padding: "13px 32px",
                                                transition: "all 0.3s ease",
                                            }}
                                            onMouseEnter={e => {
                                                (e.currentTarget as HTMLElement).style.backgroundColor = "#1A1A1A";
                                                (e.currentTarget as HTMLElement).style.color = "#F5F1EB";
                                            }}
                                            onMouseLeave={e => {
                                                (e.currentTarget as HTMLElement).style.backgroundColor = "transparent";
                                                (e.currentTarget as HTMLElement).style.color = "#1A1A1A";
                                            }}
                                        >
                                            Learn More About Us
                                            <ArrowRight className="h-4 w-4" />
                                        </button>
                                    </Link>
                                </motion.div>

                                {/* ── RIGHT: Image + 5+ badge ── */}
                                <motion.div
                                    className="about-img-col"
                                    {...fadeUp}
                                    transition={{ duration: 0.7, delay: 0.15 }}
                                    style={{ position: "relative" }}
                                >
                                    {/* Main image — portrait 4K */}
                                    <div
                                        className="about-img-wrap"
                                        style={{
                                            borderRadius: 20,
                                            overflow: "hidden",
                                            height: "clamp(520px, 70vh, 720px)",
                                            boxShadow: "0 32px 80px rgba(0,0,0,0.16)",
                                            position: "relative",
                                        }}
                                    >
                                        <img
                                            src={homeContent?.aboutPreview?.imageUrl || "/about-portrait.jpg"}
                                            alt="UrbanHouseDesign Studio"
                                            style={{
                                                width: "100%",
                                                height: "100%",
                                                objectFit: "cover",
                                                objectPosition: "center 30%",
                                                display: "block",
                                            }}
                                        />
                                        {/* Subtle bottom gradient */}
                                        <div style={{
                                            position: "absolute",
                                            inset: 0,
                                            background: "linear-gradient(to top, rgba(0,0,0,0.22) 0%, transparent 45%)",
                                            pointerEvents: "none",
                                        }} />
                                    </div>

                                    {/* ── 5+ Years Badge — unique animated ── */}
                                    <motion.div
                                        initial={{ opacity: 0, scale: 0.8 }}
                                        whileInView={{ opacity: 1, scale: 1 }}
                                        viewport={{ once: true }}
                                        transition={{ duration: 0.7, delay: 0.5, ease: "easeOut" }}
                                        style={{
                                            position: "absolute",
                                            bottom: -28,
                                            left: -28,
                                            width: 148,
                                            height: 148,
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "center",
                                        }}
                                    >
                                        {/* Rotating outer ring */}
                                        <svg
                                            width="148"
                                            height="148"
                                            viewBox="0 0 148 148"
                                            style={{ position: "absolute", inset: 0, animation: "ringRotate 8s linear infinite" }}
                                        >
                                            <circle cx="74" cy="74" r="68" fill="none" stroke={GOLD} strokeWidth="1" strokeDasharray="8 6" opacity="0.5" />
                                        </svg>
                                        {/* Static inner ring */}
                                        <svg width="148" height="148" viewBox="0 0 148 148" style={{ position: "absolute", inset: 0 }}>
                                            <circle cx="74" cy="74" r="56" fill="none" stroke={GOLD} strokeWidth="1.5" opacity="0.25" />
                                        </svg>

                                        {/* White disc */}
                                        <div style={{
                                            width: 108,
                                            height: 108,
                                            borderRadius: "50%",
                                            backgroundColor: "#FFFFFF",
                                            boxShadow: "0 8px 32px rgba(0,0,0,0.14)",
                                            display: "flex",
                                            flexDirection: "column",
                                            alignItems: "center",
                                            justifyContent: "center",
                                            position: "relative",
                                            zIndex: 2,
                                        }}>
                                            <span style={{
                                                fontFamily: "'Playfair Display', Georgia, serif",
                                                fontSize: "2.4rem",
                                                fontWeight: 800,
                                                color: GOLD,
                                                lineHeight: 1,
                                                animation: "countUp 0.8s ease forwards",
                                                animationDelay: "0.6s",
                                                opacity: 0,
                                            }}>
                                                5+
                                            </span>
                                            <span style={{
                                                fontFamily: "'Inter', sans-serif",
                                                fontSize: "0.48rem",
                                                letterSpacing: "0.22em",
                                                textTransform: "uppercase",
                                                color: "#8A8480",
                                                textAlign: "center",
                                                lineHeight: 1.4,
                                                marginTop: 4,
                                                maxWidth: 72,
                                            }}>
                                                Years of<br />Experience
                                            </span>
                                        </div>
                                    </motion.div>

                                    {/* Small gold accent dot top-right */}
                                    <div style={{
                                        position: "absolute",
                                        top: -16,
                                        right: -16,
                                        width: 48,
                                        height: 48,
                                        borderRadius: "50%",
                                        border: `2px solid ${GOLD}`,
                                        opacity: 0.3,
                                    }} />
                                    <div style={{
                                        position: "absolute",
                                        top: -8,
                                        right: -8,
                                        width: 12,
                                        height: 12,
                                        borderRadius: "50%",
                                        backgroundColor: GOLD,
                                        opacity: 0.6,
                                    }} />
                                </motion.div>
                            </div>
                        </div>
                    </section>
                );

            case "portfolio":
                return (
                    <section key="portfolio" id="portfolio" className="py-28" style={{ backgroundColor: IVORY }}>
                        <div className="container mx-auto px-6 md:px-12">
                            <motion.div {...fadeUp} className="text-center mb-16">
                                <span className="text-xs font-semibold tracking-[0.25em] uppercase mb-4 block" style={{ color: GOLD, fontFamily: "'Inter', sans-serif" }}>
                                    Our Work
                                </span>
                                <h2 className="text-4xl md:text-5xl font-bold" style={{ fontFamily: "'Playfair Display', Georgia, serif", color: "#1A1A1A" }}>
                                    Our Finest Work
                                </h2>
                                <div className="h-0.5 w-16 mx-auto mt-5" style={{ backgroundColor: GOLD }} />
                            </motion.div>

                            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 max-w-7xl mx-auto">
                                {displayPortfolio.map((project, index) => (
                                    <motion.div
                                        key={project.id}
                                        {...fadeUp}
                                        transition={{ duration: 0.5, delay: index * 0.1 }}
                                        className="group relative overflow-hidden rounded-2xl cursor-pointer bg-gray-100"
                                        style={{ height: "288px" }}
                                    >
                                        {(project.afterImageUrl || project.beforeImageUrl) && (
                                            <img
                                                src={project.afterImageUrl || project.beforeImageUrl}
                                                alt={project.title}
                                                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                                            />
                                        )}
                                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent opacity-60 group-hover:opacity-90 transition-opacity duration-300" />
                                        <div className="absolute bottom-0 left-0 right-0 p-6 translate-y-2 group-hover:translate-y-0 transition-transform duration-300">
                                            <p className="text-xs font-semibold uppercase tracking-wider mb-1" style={{ color: GOLD, fontFamily: "'Inter', sans-serif" }}>
                                                {project.category === 'residential' ? 'Residential' : 'Commercial'}
                                            </p>
                                            <h3 className="text-lg font-bold text-white" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
                                                {project.title}
                                            </h3>
                                            <p className="text-sm text-gray-300 mt-1 opacity-0 group-hover:opacity-100 transition-opacity duration-300" style={{ fontFamily: "'Inter', sans-serif" }}>
                                                {project.location}
                                            </p>
                                        </div>
                                    </motion.div>
                                ))}
                            </div>

                            <motion.div {...fadeUp} className="text-center mt-12">
                                <Link href="/portfolio">
                                    <button
                                        className="inline-flex items-center gap-2 px-8 py-4 rounded-full border-2 font-semibold text-sm transition-all duration-300 hover:text-white group"
                                        style={{ borderColor: GOLD, color: GOLD, fontFamily: "'Inter', sans-serif" }}
                                        onMouseEnter={e => { e.currentTarget.style.backgroundColor = GOLD; e.currentTarget.style.color = "#fff"; }}
                                        onMouseLeave={e => { e.currentTarget.style.backgroundColor = "transparent"; e.currentTarget.style.color = GOLD; }}
                                    >
                                        View All Projects
                                        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                                    </button>
                                </Link>
                            </motion.div>
                        </div>
                    </section>
                );

            case "testimonials":
                return (
                    <section key="testimonials" id="testimonials" className="py-28" style={{ backgroundColor: IVORY }}>
                        <div className="container mx-auto px-6 md:px-12">
                            <motion.div {...fadeUp} className="text-center mb-16">
                                <span className="text-xs font-semibold tracking-[0.25em] uppercase mb-4 block" style={{ color: GOLD, fontFamily: "'Inter', sans-serif" }}>
                                    Client Reviews
                                </span>
                                <h2 className="text-4xl md:text-5xl font-bold" style={{ fontFamily: "'Playfair Display', Georgia, serif", color: "#1A1A1A" }}>
                                    What Our Clients Say
                                </h2>
                                <div className="h-0.5 w-16 mx-auto mt-5" style={{ backgroundColor: GOLD }} />
                            </motion.div>
                            <TestimonialSlider testimonials={displayTestimonials} accentColor={GOLD} />
                        </div>
                    </section>
                );

            case "whyChooseUs":
                return (
                    <section key="whyChooseUs" id="whyChooseUs" style={{ backgroundColor: IVORY, padding: "100px 0" }}>
                        <style>{`
                            @media (max-width: 768px) {
                                .wcu-two-col { grid-template-columns: 1fr !important; }
                                .wcu-img-col { display: none !important; }
                            }
                            .wcu-feature {
                                display: flex;
                                align-items: flex-start;
                                gap: 20px;
                                padding: 24px 0;
                                border-bottom: 1px solid ${BORDER};
                                transition: transform 0.3s ease;
                            }
                            .wcu-feature:last-child { border-bottom: none; }
                            .wcu-feature:hover { transform: translateX(6px); }
                            .wcu-icon-wrap {
                                width: 52px;
                                height: 52px;
                                border-radius: 14px;
                                background: white;
                                box-shadow: 0 4px 16px rgba(197,164,109,0.15);
                                display: flex;
                                align-items: center;
                                justify-content: center;
                                flex-shrink: 0;
                                border: 1px solid ${BORDER};
                            }
                            .wcu-villa-img { transition: transform 0.9s ease; }
                            .wcu-villa-wrap:hover .wcu-villa-img { transform: scale(1.04); }
                        `}</style>

                        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 clamp(24px, 5vw, 80px)" }}>
                            <div className="wcu-two-col" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "clamp(40px, 6vw, 96px)", alignItems: "center" }}>

                                {/* ── LEFT: Villa Image ── */}
                                <motion.div
                                    className="wcu-img-col"
                                    {...fadeUp}
                                    transition={{ duration: 0.8, delay: 0.1 }}
                                    style={{ position: "relative" }}
                                >
                                    <div
                                        className="wcu-villa-wrap"
                                        style={{
                                            borderRadius: 20,
                                            overflow: "hidden",
                                            height: "clamp(500px, 68vh, 700px)",
                                            boxShadow: "0 32px 80px rgba(0,0,0,0.14)",
                                        }}
                                    >
                                        <img
                                            className="wcu-villa-img"
                                            src="/why-choose-villa.jpg"
                                            alt="Luxury Villa by UrbanHouseDesign"
                                            style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center 20%", display: "block" }}
                                        />
                                        {/* Overlay */}
                                        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to top, rgba(0,0,0,0.28) 0%, transparent 50%)", pointerEvents: "none" }} />
                                    </div>

                                    {/* Gold frame accent — top-left */}
                                    <div style={{ position: "absolute", top: -14, left: -14, width: 60, height: 60, borderTop: `2px solid ${GOLD}`, borderLeft: `2px solid ${GOLD}`, borderRadius: "4px 0 0 0", opacity: 0.6 }} />
                                    {/* Gold frame accent — bottom-right */}
                                    <div style={{ position: "absolute", bottom: -14, right: -14, width: 60, height: 60, borderBottom: `2px solid ${GOLD}`, borderRight: `2px solid ${GOLD}`, borderRadius: "0 0 4px 0", opacity: 0.6 }} />

                                    {/* Trust badge */}
                                    <div style={{
                                        position: "absolute",
                                        bottom: 28,
                                        left: 24,
                                        backgroundColor: "rgba(245,241,235,0.95)",
                                        backdropFilter: "blur(12px)",
                                        padding: "14px 20px",
                                        borderLeft: `3px solid ${GOLD}`,
                                        borderRadius: "0 8px 8px 0",
                                    }}>
                                        <div style={{ fontFamily: "'Playfair Display', serif", fontSize: "1.4rem", fontWeight: 800, color: GOLD, lineHeight: 1 }}>5+</div>
                                        <div style={{ fontFamily: "'Inter', sans-serif", fontSize: "0.58rem", letterSpacing: "0.2em", textTransform: "uppercase", color: "#8A8480", marginTop: 3 }}>Years of Trust</div>
                                    </div>
                                </motion.div>

                                {/* ── RIGHT: Content ── */}
                                <motion.div {...fadeUp} transition={{ duration: 0.7, delay: 0.2 }}>
                                    <span style={{ fontFamily: "'Inter', sans-serif", fontSize: "0.62rem", letterSpacing: "0.35em", textTransform: "uppercase", color: GOLD, fontWeight: 600, display: "block", marginBottom: 16 }}>
                                        Why Choose Us
                                    </span>

                                    <h2 style={{
                                        fontFamily: "'Playfair Display', Georgia, serif",
                                        fontSize: "clamp(2rem, 3.5vw, 3rem)",
                                        fontWeight: 800,
                                        lineHeight: 1.12,
                                        color: "#1A1A1A",
                                        marginBottom: 8,
                                        letterSpacing: "-0.01em",
                                    }}>
                                        Why You Should
                                    </h2>
                                    <h2 style={{
                                        fontFamily: "'Playfair Display', Georgia, serif",
                                        fontSize: "clamp(2rem, 3.5vw, 3rem)",
                                        fontWeight: 800,
                                        lineHeight: 1.12,
                                        color: "#1A1A1A",
                                        marginBottom: 20,
                                        letterSpacing: "-0.01em",
                                    }}>
                                        <em style={{ fontStyle: "italic", color: GOLD }}>Trust Us?</em>
                                    </h2>

                                    <div style={{ width: 44, height: 2, backgroundColor: GOLD, marginBottom: 20 }} />

                                    <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "0.875rem", lineHeight: 1.8, color: "#6B6560", marginBottom: 36, maxWidth: 480 }}>
                                        At UrbanHouseDesign, we believe exceptional architecture begins with trust, creativity, and a clear understanding of your vision. Our commitment to quality, innovation, and personalized service ensures every project reflects excellence in design and execution.
                                    </p>

                                    {/* Feature list */}
                                    <div>
                                        {[
                                            {
                                                icon: (
                                                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={GOLD} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                                                        <circle cx="12" cy="12" r="10"/><path d="M8 12l3 3 5-5"/>
                                                    </svg>
                                                ),
                                                title: "Design Approach",
                                                desc: "We follow a client-centric design philosophy, combining aesthetics with functionality to create timeless spaces tailored to your lifestyle.",
                                            },
                                            {
                                                icon: (
                                                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={GOLD} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                                                        <path d="M9 18h6M12 2a7 7 0 0 1 4 12.9V17a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1v-2.1A7 7 0 0 1 12 2z"/>
                                                    </svg>
                                                ),
                                                title: "Innovative Solutions",
                                                desc: "Our team embraces innovation at every stage — blending modern techniques, sustainable materials, and creative concepts to bring your ideas to life.",
                                            },
                                            {
                                                icon: (
                                                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={GOLD} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                                                        <rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="M8 14h4m-4 4h8"/>
                                                    </svg>
                                                ),
                                                title: "Project Management",
                                                desc: "From concept to completion, we manage every detail with precision and care — delivering on time, on budget, and beyond expectations.",
                                            },
                                        ].map((f, i) => (
                                            <motion.div
                                                key={f.title}
                                                className="wcu-feature"
                                                initial={{ opacity: 0, x: -20 }}
                                                whileInView={{ opacity: 1, x: 0 }}
                                                viewport={{ once: true }}
                                                transition={{ duration: 0.5, delay: 0.3 + i * 0.12 }}
                                            >
                                                <div className="wcu-icon-wrap">{f.icon}</div>
                                                <div>
                                                    <h4 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1rem", fontWeight: 700, color: "#1A1A1A", marginBottom: 6 }}>
                                                        {f.title}
                                                    </h4>
                                                    <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "0.82rem", color: "#6B6560", lineHeight: 1.7 }}>
                                                        {f.desc}
                                                    </p>
                                                </div>
                                            </motion.div>
                                        ))}
                                    </div>

                                    <Link href="/about" style={{ display: "inline-block", marginTop: 36 }}>
                                        <button
                                            style={{
                                                display: "inline-flex", alignItems: "center", gap: 8,
                                                fontFamily: "'Inter', sans-serif", fontSize: "0.72rem",
                                                fontWeight: 600, letterSpacing: "0.15em", textTransform: "uppercase",
                                                color: "#1A1A1A", background: "transparent",
                                                border: "1px solid #1A1A1A", cursor: "pointer",
                                                padding: "13px 32px", transition: "all 0.3s ease",
                                            }}
                                            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.backgroundColor = "#1A1A1A"; (e.currentTarget as HTMLElement).style.color = "#F5F1EB"; }}
                                            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; (e.currentTarget as HTMLElement).style.color = "#1A1A1A"; }}
                                        >
                                            Learn More About Us <ArrowRight className="h-4 w-4" />
                                        </button>
                                    </Link>
                                </motion.div>
                            </div>
                        </div>
                    </section>
                );

            case "cta":
                return (
                    <section key="cta" id="cta" className="py-28" style={{ backgroundColor: DARK }}>
                        <div className="container mx-auto px-6 md:px-12">
                            <motion.div {...fadeUp} className="max-w-3xl mx-auto text-center space-y-8">
                                <span className="text-xs font-semibold tracking-[0.25em] uppercase block" style={{ color: GOLD, fontFamily: "'Inter', sans-serif" }}>
                                    Get Started
                                </span>
                                <h2
                                    className="text-4xl md:text-5xl font-bold"
                                    style={{ fontFamily: "'Playfair Display', Georgia, serif", color: GOLD }}
                                >
                                    {homeContent?.cta?.heading || "Start Your Interior Journey Today"}
                                </h2>
                                <p className="text-lg" style={{ color: "#A89880", fontFamily: "'Inter', sans-serif" }}>
                                    {homeContent?.cta?.subheading || "Book a free consultation with our design experts and transform your space."}
                                </p>
                                <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-2">
                                    <Link href="/estimate">
                                        <button
                                            className="px-10 py-4 rounded-full font-semibold text-base text-white transition-all duration-300 hover:opacity-90 hover:scale-105"
                                            style={{ backgroundColor: GOLD, fontFamily: "'Inter', sans-serif" }}
                                        >
                                            Get Free Estimate
                                        </button>
                                    </Link>
                                    <Link href="/book-consultation">
                                        <button
                                            className="px-10 py-4 rounded-full font-semibold text-base border-2 transition-all duration-300 hover:bg-white/10"
                                            style={{ borderColor: "#A89880", color: "#E8DCC8", fontFamily: "'Inter', sans-serif" }}
                                        >
                                            Book Consultation
                                        </button>
                                    </Link>
                                </div>
                            </motion.div>
                        </div>
                    </section>
                );

            case "customSections":
                if (!homeContent?.customSections || homeContent.customSections.length === 0) return null;
                return (
                    <React.Fragment key="customSections">
                        {homeContent.customSections
                            .sort((a, b) => a.order - b.order)
                            .map((section) => (
                                <section key={section.id} className="py-28" style={{ backgroundColor: IVORY }}>
                                    <div className="container mx-auto px-6 md:px-12">
                                        <div className={`grid ${section.imageUrl ? "md:grid-cols-2" : "md:grid-cols-1"} gap-16 items-center max-w-7xl mx-auto`}>
                                            <motion.div {...fadeUp} className="space-y-6">
                                                <h2 className="text-4xl md:text-5xl font-bold leading-tight" style={{ fontFamily: "'Playfair Display', Georgia, serif", color: "#1A1A1A" }}>
                                                    {section.title}
                                                </h2>
                                                <div className="h-0.5 w-12" style={{ backgroundColor: GOLD }} />
                                                <p className="text-base leading-relaxed whitespace-pre-line" style={{ color: "#6B6560", fontFamily: "'Inter', sans-serif" }}>
                                                    {section.description}
                                                </p>
                                            </motion.div>
                                            {section.imageUrl && (
                                                <motion.div {...fadeUp} transition={{ duration: 0.7, delay: 0.15 }} className="relative h-[480px] rounded-3xl overflow-hidden shadow-xl">
                                                    <img src={section.imageUrl} alt={section.title} className="w-full h-full object-cover" />
                                                </motion.div>
                                            )}
                                        </div>
                                    </div>
                                </section>
                            ))}
                    </React.Fragment>
                );

            case "contact":
                return (
                    <section key="contact" id="contact" className="py-16 md:py-28" style={{ backgroundColor: "#FFFFFF" }}>
                        <style>{`
                            .contact-card { padding: 2rem; }
                            .contact-map { display: block; }
                            .contact-btn-row { flex-direction: row; }
                            @media (max-width: 768px) {
                                .contact-card { padding: 1.6rem; }
                                .contact-map { display: none; }
                                .contact-btn-row { flex-direction: column; gap: .75rem; }
                                .contact-btn-row a { width: 100%; }
                                .contact-btn-row button { width: 100%; justify-content: center; text-align: center; }
                            }
                        `}</style>
                        <div className="container mx-auto px-5 md:px-12">
                            <motion.div {...fadeUp} className="text-center mb-10 md:mb-16">
                                <span className="text-xs font-semibold tracking-[0.25em] uppercase mb-3 block" style={{ color: GOLD, fontFamily: "'Inter', sans-serif" }}>
                                    Contact Us
                                </span>
                                <h2 className="text-3xl md:text-5xl font-bold" style={{ fontFamily: "'Playfair Display', Georgia, serif", color: "#1A1A1A" }}>
                                    Get in Touch
                                </h2>
                                <div className="h-0.5 w-14 mx-auto mt-4" style={{ backgroundColor: GOLD }} />
                            </motion.div>

                            <motion.div {...fadeUp} className="max-w-5xl mx-auto rounded-2xl overflow-hidden shadow-2xl grid md:grid-cols-2">
                                {/* ── Dark info panel ── */}
                                <div className="contact-card space-y-6" style={{ backgroundColor: DARK }}>
                                    <div>
                                        <h3 className="text-xl md:text-2xl font-bold mb-2" style={{ fontFamily: "'Playfair Display', Georgia, serif", color: "#E8DCC8" }}>
                                            Let&apos;s Discuss Your Space
                                        </h3>
                                        <p className="text-sm leading-relaxed" style={{ color: "#A89880", fontFamily: "'Inter', sans-serif" }}>
                                            Ready to start your project? Reach out to our design experts today.
                                        </p>
                                    </div>

                                    {/* divider */}
                                    <div className="h-px" style={{ backgroundColor: "rgba(255,255,255,0.07)" }} />

                                    <div className="space-y-4">
                                        <a href={`mailto:${brand?.email || "uhdcare@gmail.com"}`} className="flex items-center gap-3 group">
                                            <div className="h-10 w-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors group-hover:bg-[#C6A87D]/20" style={{ backgroundColor: `${GOLD}18` }}>
                                                <Mail className="h-4 w-4" style={{ color: GOLD }} />
                                            </div>
                                            <div>
                                                <p className="text-xs mb-0.5" style={{ color: "#6B5A48", fontFamily: "'Inter', sans-serif" }}>Email us at</p>
                                                <p className="text-sm font-semibold" style={{ color: "#E8DCC8", fontFamily: "'Inter', sans-serif" }}>{brand?.email || "uhdcare@gmail.com"}</p>
                                            </div>
                                        </a>
                                        <a href={`tel:${brand?.phone || "+919098859672"}`} className="flex items-center gap-3 group">
                                            <div className="h-10 w-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors group-hover:bg-[#C6A87D]/20" style={{ backgroundColor: `${GOLD}18` }}>
                                                <Phone className="h-4 w-4" style={{ color: GOLD }} />
                                            </div>
                                            <div>
                                                <p className="text-xs mb-0.5" style={{ color: "#6B5A48", fontFamily: "'Inter', sans-serif" }}>Call us at</p>
                                                <p className="text-sm font-semibold" style={{ color: "#E8DCC8", fontFamily: "'Inter', sans-serif" }}>{brand?.phone || "+91 9098859672"}</p>
                                            </div>
                                        </a>
                                        {contactContent?.address && (
                                            <div className="flex items-start gap-3">
                                                <div className="h-10 w-10 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5" style={{ backgroundColor: `${GOLD}18` }}>
                                                    <CheckCircle className="h-4 w-4" style={{ color: GOLD }} />
                                                </div>
                                                <div>
                                                    <p className="text-xs mb-0.5" style={{ color: "#6B5A48", fontFamily: "'Inter', sans-serif" }}>Visit us</p>
                                                    <p className="text-sm font-semibold" style={{ color: "#E8DCC8", fontFamily: "'Inter', sans-serif" }}>{contactContent.address}</p>
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* divider */}
                                    <div className="h-px" style={{ backgroundColor: "rgba(255,255,255,0.07)" }} />

                                    <div className="contact-btn-row flex gap-3 pt-1">
                                        <Link href="/contact" style={{ flex: 1 }}>
                                            <button className="w-full py-3 rounded-xl text-sm font-semibold transition-all hover:opacity-90 flex items-center justify-center gap-2" style={{ backgroundColor: GOLD, color: "#1A1A1A", fontFamily: "'Inter', sans-serif", letterSpacing: ".06em" }}>
                                                <Mail className="h-4 w-4" />
                                                Send Message
                                            </button>
                                        </Link>
                                        <a href="https://api.whatsapp.com/send/?phone=919098859672&text=Hello%2C+I+am+interested+in+your+services" target="_blank" rel="noopener noreferrer" style={{ flex: 1 }}>
                                            <button className="w-full py-3 rounded-xl text-sm font-semibold border transition-all hover:bg-white/10 flex items-center justify-center gap-2" style={{ borderColor: `${GOLD}55`, color: "#E8DCC8", fontFamily: "'Inter', sans-serif", letterSpacing: ".06em" }}>
                                                <Phone className="h-4 w-4" />
                                                WhatsApp
                                            </button>
                                        </a>
                                    </div>
                                </div>

                                {/* ── Map / image (desktop only) ── */}
                                <div className="contact-map relative h-[420px] md:h-auto">
                                    {contactContent?.googleMapEmbedLink ? (
                                        (() => {
                                            let src = contactContent.googleMapEmbedLink;
                                            if (src.includes("<iframe")) src = src.match(/src="([^"]+)"/)?.[1] || "";
                                            const isTrusted = src.startsWith("https://www.google.com/maps/embed") || src.startsWith("https://maps.google.com/maps");
                                            return isTrusted ? (
                                                <iframe src={src} className="absolute inset-0 w-full h-full grayscale opacity-80" style={{ border: 0 }} allowFullScreen loading="lazy" referrerPolicy="no-referrer-when-downgrade" title="Office Location" />
                                            ) : (
                                                <div className="absolute inset-0 flex items-center justify-center" style={{ backgroundColor: IVORY }}>
                                                    <p className="text-sm" style={{ color: "#6B6560" }}>Map unavailable</p>
                                                </div>
                                            );
                                        })()
                                    ) : (
                                        <img
                                            src="https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=800&q=80"
                                            alt="Office"
                                            className="absolute inset-0 w-full h-full object-cover"
                                        />
                                    )}
                                </div>
                            </motion.div>
                        </div>
                    </section>
                );

            default:
                return null;
        }
    };

    // Inject stats + process sections around the sectionLayout
    const renderAllSections = () => {
        const sections: React.ReactNode[] = [];
        let heroRendered = false;
        let portfolioRendered = false;

        const enabled = sectionLayout.filter((s) => s.enabled);

        for (const s of enabled) {
            sections.push(renderSection(s.id));

            // After hero: stats bar (removed)
            if (s.id === "hero" && !heroRendered) {
                heroRendered = true;
            }

            // After portfolio: Why Choose Us section
            if (s.id === "portfolio" && !portfolioRendered) {
                portfolioRendered = true;
                sections.push(
                    <section key="why-choose-us-inline" style={{ backgroundColor: IVORY, padding: "100px 0" }}>
                        <style>{`
                            @media (max-width: 768px) {
                                .wcu2-two-col { grid-template-columns: 1fr !important; }
                                .wcu2-img-col { display: none !important; }
                            }
                            .wcu2-feature {
                                display: flex;
                                align-items: flex-start;
                                gap: 20px;
                                padding: 24px 0;
                                border-bottom: 1px solid ${BORDER};
                                transition: transform 0.3s ease;
                            }
                            .wcu2-feature:last-child { border-bottom: none; }
                            .wcu2-feature:hover { transform: translateX(6px); }
                            .wcu2-icon-wrap {
                                width: 52px;
                                height: 52px;
                                border-radius: 14px;
                                background: white;
                                box-shadow: 0 4px 16px rgba(197,164,109,0.15);
                                display: flex;
                                align-items: center;
                                justify-content: center;
                                flex-shrink: 0;
                                border: 1px solid ${BORDER};
                            }
                            .wcu2-img { transition: transform 0.9s ease; }
                            .wcu2-wrap:hover .wcu2-img { transform: scale(1.04); }
                        `}</style>
                        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 clamp(24px, 5vw, 80px)" }}>
                            <div className="wcu2-two-col" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "clamp(40px, 6vw, 96px)", alignItems: "center" }}>

                                {/* Left: Villa Image */}
                                <motion.div className="wcu2-img-col" {...fadeUp} transition={{ duration: 0.8, delay: 0.1 }} style={{ position: "relative" }}>
                                    <div className="wcu2-wrap" style={{ borderRadius: 20, overflow: "hidden", height: "clamp(500px, 68vh, 700px)", boxShadow: "0 32px 80px rgba(0,0,0,0.14)" }}>
                                        <img className="wcu2-img" src="/why-choose-villa.jpg" alt="Luxury Villa by UrbanHouseDesign"
                                            style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center 20%", display: "block" }} />
                                        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to top, rgba(0,0,0,0.28) 0%, transparent 50%)", pointerEvents: "none" }} />
                                    </div>
                                    {/* Corner accents */}
                                    <div style={{ position: "absolute", top: -14, left: -14, width: 60, height: 60, borderTop: `2px solid ${GOLD}`, borderLeft: `2px solid ${GOLD}`, opacity: 0.6 }} />
                                    <div style={{ position: "absolute", bottom: -14, right: -14, width: 60, height: 60, borderBottom: `2px solid ${GOLD}`, borderRight: `2px solid ${GOLD}`, opacity: 0.6 }} />
                                    {/* Badge */}
                                    <div style={{ position: "absolute", bottom: 28, left: 24, backgroundColor: "rgba(245,241,235,0.95)", backdropFilter: "blur(12px)", padding: "14px 20px", borderLeft: `3px solid ${GOLD}`, borderRadius: "0 8px 8px 0" }}>
                                        <div style={{ fontFamily: "'Playfair Display', serif", fontSize: "1.4rem", fontWeight: 800, color: GOLD, lineHeight: 1 }}>5+</div>
                                        <div style={{ fontFamily: "'Inter', sans-serif", fontSize: "0.58rem", letterSpacing: "0.2em", textTransform: "uppercase", color: "#8A8480", marginTop: 3 }}>Years of Trust</div>
                                    </div>
                                </motion.div>

                                {/* Right: Content */}
                                <motion.div {...fadeUp} transition={{ duration: 0.7, delay: 0.2 }}>
                                    <span style={{ fontFamily: "'Inter', sans-serif", fontSize: "0.62rem", letterSpacing: "0.35em", textTransform: "uppercase", color: GOLD, fontWeight: 600, display: "block", marginBottom: 16 }}>
                                        Why Choose Us
                                    </span>
                                    <h2 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "clamp(2rem, 3.5vw, 3rem)", fontWeight: 800, lineHeight: 1.12, color: "#1A1A1A", marginBottom: 8, letterSpacing: "-0.01em" }}>
                                        Why You Should
                                    </h2>
                                    <h2 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "clamp(2rem, 3.5vw, 3rem)", fontWeight: 800, lineHeight: 1.12, marginBottom: 20, letterSpacing: "-0.01em" }}>
                                        <em style={{ fontStyle: "italic", color: GOLD }}>Trust Us?</em>
                                    </h2>
                                    <div style={{ width: 44, height: 2, backgroundColor: GOLD, marginBottom: 20 }} />
                                    <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "0.875rem", lineHeight: 1.8, color: "#6B6560", marginBottom: 36, maxWidth: 480 }}>
                                        At UrbanHouseDesign, we believe exceptional architecture begins with trust, creativity, and a clear understanding of your vision. Our commitment to quality, innovation, and personalized service ensures every project reflects excellence in design and execution.
                                    </p>
                                    <div>
                                        {[
                                            {
                                                icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={GOLD} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 12l3 3 5-5"/></svg>,
                                                title: "Design Approach",
                                                desc: "We follow a client-centric design philosophy, combining aesthetics with functionality to create timeless spaces tailored to your lifestyle and needs.",
                                            },
                                            {
                                                icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={GOLD} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18h6M12 2a7 7 0 0 1 4 12.9V17a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1v-2.1A7 7 0 0 1 12 2z"/></svg>,
                                                title: "Innovative Solutions",
                                                desc: "Our team embraces innovation at every stage — blending modern techniques, sustainable materials, and creative concepts to bring your ideas to life.",
                                            },
                                            {
                                                icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={GOLD} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="M8 14h4m-4 4h8"/></svg>,
                                                title: "Project Management",
                                                desc: "From concept to completion, we manage every detail with precision and care — delivering on time, on budget, and beyond expectations.",
                                            },
                                        ].map((f, i) => (
                                            <motion.div key={f.title} className="wcu2-feature"
                                                initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }}
                                                viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.3 + i * 0.12 }}>
                                                <div className="wcu2-icon-wrap">{f.icon}</div>
                                                <div>
                                                    <h4 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1rem", fontWeight: 700, color: "#1A1A1A", marginBottom: 6 }}>{f.title}</h4>
                                                    <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "0.82rem", color: "#6B6560", lineHeight: 1.7 }}>{f.desc}</p>
                                                </div>
                                            </motion.div>
                                        ))}
                                    </div>
                                    <Link href="/about" style={{ display: "inline-block", marginTop: 36 }}>
                                        <button style={{ display: "inline-flex", alignItems: "center", gap: 8, fontFamily: "'Inter', sans-serif", fontSize: "0.72rem", fontWeight: 600, letterSpacing: "0.15em", textTransform: "uppercase", color: "#1A1A1A", background: "transparent", border: "1px solid #1A1A1A", cursor: "pointer", padding: "13px 32px", transition: "all 0.3s ease" }}
                                            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.backgroundColor = "#1A1A1A"; (e.currentTarget as HTMLElement).style.color = "#F5F1EB"; }}
                                            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.backgroundColor = "transparent"; (e.currentTarget as HTMLElement).style.color = "#1A1A1A"; }}>
                                            Learn More About Us <ArrowRight className="h-4 w-4" />
                                        </button>
                                    </Link>
                                </motion.div>
                            </div>
                        </div>
                    </section>
                );
            }
        }
        return sections;
    };

    return (
        <div className="flex flex-col" style={{ backgroundColor: IVORY }}>
            {renderAllSections()}
        </div>
    );
}

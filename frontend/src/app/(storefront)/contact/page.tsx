"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Loader2, MapPin, Phone, Mail, MessageCircle, Instagram } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import { COMPANY_ID } from "@/lib/constants";
import type { ContactPageContent, BrandConfig, ThemeConfig } from "@/types/website";
import ConsultationForm from "@/components/storefront/ConsultationForm";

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

export default function ContactPage() {

    const [loading, setLoading] = useState(true);
    const [tenantId, setTenantId] = useState<string | null>(null);
    const [contactContent, setContactContent] = useState<ContactPageContent | null>(null);
    const [brand, setBrand] = useState<BrandConfig | null>(null);
    const [theme, setTheme] = useState<ThemeConfig | null>(null);

    useEffect(() => {
        let isMounted = true;
        const loadData = async () => {
            try {
                const supabase = getSupabase();
                if (isMounted) {
                    setTenantId(COMPANY_ID);
                    const { data: cfg } = await supabase
                        .from("website_config")
                        .select("brand,theme,pages")
                        .eq("id", "main")
                        .single();
                    if (cfg?.brand) setBrand(cfg.brand as BrandConfig);
                    if (cfg?.theme) setTheme(cfg.theme as ThemeConfig);
                    if (cfg?.pages?.contact) setContactContent(cfg.pages.contact as ContactPageContent);
                }
            } catch (error) {
                console.error("Error loading contact page:", error);
            } finally {
                if (isMounted) setLoading(false);
            }
        };
        loadData();
        return () => { isMounted = false; };
    }, []);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen" style={{ backgroundColor: IVORY }}>
                <Loader2 className="h-8 w-8 animate-spin" style={{ color: GOLD }} />
            </div>
        );
    }

    // UHD fallback contact info
    const phone = brand?.phone || "+91 9098859672";
    const email = brand?.email || "uhdcare@gmail.com";
    const address = contactContent?.address || "5th floor Shree Vardhan Complex, Near Lemon Tree Hotel, RNT Marg, Indore, MP 452001";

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
                            Reach Out
                        </span>
                        <h1 className="text-5xl md:text-6xl font-bold text-white" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
                            Get In Touch
                        </h1>
                        <div className="h-0.5 w-16 mx-auto mt-6" style={{ backgroundColor: GOLD }} />
                        <p className="text-gray-400 text-lg max-w-xl mx-auto mt-6" style={{ fontFamily: "'Inter', sans-serif" }}>
                            Have a project in mind? We&apos;d love to hear from you.
                        </p>
                    </motion.div>
                </div>
            </section>

            {/* Main Content */}
            <section className="container mx-auto px-6 md:px-12 py-28">
                <div className="max-w-6xl mx-auto grid lg:grid-cols-2 gap-16">
                    {/* Contact Info */}
                    <motion.div {...fadeUp} className="space-y-10">
                        <div>
                            <span className="text-xs font-semibold tracking-[0.25em] uppercase mb-4 block" style={{ color: GOLD, fontFamily: "'Inter', sans-serif" }}>
                                Contact Information
                            </span>
                            <h2 className="text-3xl md:text-4xl font-bold mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif", color: "#1A1A1A" }}>
                                Let&apos;s Discuss Your Space
                            </h2>
                            <div className="h-0.5 w-12 mb-6" style={{ backgroundColor: GOLD }} />
                            <p style={{ color: "#6B6560", fontFamily: "'Inter', sans-serif", lineHeight: "1.8" }}>
                                Our design studio is open for consultations. Visit us or reach out through any of the channels below.
                            </p>
                        </div>

                        <div className="space-y-5">
                            {/* Address */}
                            <div className="flex items-start gap-5 p-6 rounded-2xl bg-white border" style={{ borderColor: BORDER }}>
                                <div className="h-12 w-12 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${GOLD}18` }}>
                                    <MapPin className="h-6 w-6" style={{ color: GOLD }} />
                                </div>
                                <div>
                                    <h3 className="font-bold text-base mb-1" style={{ color: "#1A1A1A", fontFamily: "'Playfair Display', Georgia, serif" }}>Our Studio</h3>
                                    <p className="text-sm leading-relaxed" style={{ color: "#6B6560", fontFamily: "'Inter', sans-serif" }}>{address}</p>
                                </div>
                            </div>

                            {/* Phone */}
                            <div className="flex items-start gap-5 p-6 rounded-2xl bg-white border" style={{ borderColor: BORDER }}>
                                <div className="h-12 w-12 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${GOLD}18` }}>
                                    <Phone className="h-6 w-6" style={{ color: GOLD }} />
                                </div>
                                <div>
                                    <h3 className="font-bold text-base mb-1" style={{ color: "#1A1A1A", fontFamily: "'Playfair Display', Georgia, serif" }}>Direct Call</h3>
                                    <a href={`tel:${phone}`} className="text-sm font-medium transition-colors" style={{ color: GOLD, fontFamily: "'Inter', sans-serif" }}>
                                        {phone}
                                    </a>
                                    <br />
                                    <a href="tel:+917723054117" className="text-sm font-medium transition-colors" style={{ color: GOLD, fontFamily: "'Inter', sans-serif" }}>
                                        +91 7723054117
                                    </a>
                                </div>
                            </div>

                            {/* Email */}
                            <div className="flex items-start gap-5 p-6 rounded-2xl bg-white border" style={{ borderColor: BORDER }}>
                                <div className="h-12 w-12 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${GOLD}18` }}>
                                    <Mail className="h-6 w-6" style={{ color: GOLD }} />
                                </div>
                                <div>
                                    <h3 className="font-bold text-base mb-1" style={{ color: "#1A1A1A", fontFamily: "'Playfair Display', Georgia, serif" }}>Email Us</h3>
                                    <a href={`mailto:${email}`} className="text-sm font-medium" style={{ color: GOLD, fontFamily: "'Inter', sans-serif" }}>
                                        {email}
                                    </a>
                                </div>
                            </div>
                        </div>

                        {/* Social Links */}
                        {(contactContent?.whatsappNumber || contactContent?.instagramUrl || contactContent?.facebookUrl) && (
                            <div>
                                <h3 className="font-bold text-base mb-5" style={{ color: "#1A1A1A", fontFamily: "'Playfair Display', Georgia, serif" }}>Connect With Us</h3>
                                <div className="flex gap-4">
                                    {contactContent.whatsappNumber && (
                                        <a
                                            href={`https://wa.me/${contactContent.whatsappNumber.replace(/[^0-9]/g, "")}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="h-12 w-12 rounded-xl flex items-center justify-center border transition-all"
                                            style={{ borderColor: BORDER, color: "#25D366" }}
                                            onMouseEnter={e => { e.currentTarget.style.backgroundColor = "#25D366"; e.currentTarget.style.color = "#fff"; e.currentTarget.style.borderColor = "#25D366"; }}
                                            onMouseLeave={e => { e.currentTarget.style.backgroundColor = "transparent"; e.currentTarget.style.color = "#25D366"; e.currentTarget.style.borderColor = BORDER; }}
                                        >
                                            <MessageCircle className="h-6 w-6" />
                                        </a>
                                    )}
                                    {contactContent.instagramUrl && (
                                        <a
                                            href={contactContent.instagramUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="h-12 w-12 rounded-xl flex items-center justify-center border transition-all"
                                            style={{ borderColor: BORDER, color: "#E1306C" }}
                                            onMouseEnter={e => { e.currentTarget.style.backgroundColor = "#E1306C"; e.currentTarget.style.color = "#fff"; e.currentTarget.style.borderColor = "#E1306C"; }}
                                            onMouseLeave={e => { e.currentTarget.style.backgroundColor = "transparent"; e.currentTarget.style.color = "#E1306C"; e.currentTarget.style.borderColor = BORDER; }}
                                        >
                                            <Instagram className="h-6 w-6" />
                                        </a>
                                    )}
                                </div>
                            </div>
                        )}
                    </motion.div>

                    {/* Form */}
                    <motion.div {...fadeUp} transition={{ duration: 0.6, delay: 0.15 }}>
                        <div className="bg-white rounded-3xl p-10 shadow-sm border" style={{ borderColor: BORDER }}>
                            <h2 className="text-2xl font-bold mb-2" style={{ fontFamily: "'Playfair Display', Georgia, serif", color: "#1A1A1A" }}>
                                Send Us a Message
                            </h2>
                            <p className="text-sm mb-8" style={{ color: "#6B6560", fontFamily: "'Inter', sans-serif" }}>
                                Fill out the form and our team will get back to you within 24 hours.
                            </p>
                            {tenantId && (
                                <ConsultationForm
                                    tenantId={tenantId}
                                    storeId="uhd-design"
                                />
                            )}
                        </div>
                    </motion.div>
                </div>

                {/* Map Section */}
                {contactContent?.googleMapEmbedLink && (
                    <motion.div {...fadeUp} className="w-full h-[400px] rounded-3xl overflow-hidden shadow-lg mt-20 max-w-6xl mx-auto">
                        <iframe
                            src={contactContent.googleMapEmbedLink}
                            width="100%"
                            height="100%"
                            style={{ border: 0 }}
                            allowFullScreen
                            loading="lazy"
                            referrerPolicy="no-referrer-when-downgrade"
                            className="grayscale opacity-80"
                        />
                    </motion.div>
                )}
            </section>
        </div>
    );
}

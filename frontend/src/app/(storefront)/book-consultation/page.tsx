"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Loader2, CheckCircle2 } from "lucide-react";
import ConsultationForm from "@/components/storefront/ConsultationForm";
import { useCustomerAuth } from "@/hooks/useCustomerAuth";

const GOLD = "#C5A46D";
const DARK = "#1C1209";
const IVORY = "#F5F1E8";
const BORDER = "#E5E0D8";

export default function BookConsultationPage() {

    const router = useRouter();
    const { customer, loading: authLoading } = useCustomerAuth();
    const [isSuccess, setIsSuccess] = useState(false);

    if (authLoading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen space-y-4" style={{ backgroundColor: IVORY }}>
                <Loader2 className="h-8 w-8 animate-spin" style={{ color: GOLD }} />
                <p className="font-medium" style={{ color: "#6B6560", fontFamily: "'Inter', sans-serif" }}>Loading...</p>
            </div>
        );
    }

    if (isSuccess) {
        return (
            <div className="container mx-auto px-4 py-24 flex justify-center min-h-screen items-center" style={{ backgroundColor: IVORY }}>
                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="max-w-md w-full text-center bg-white rounded-3xl overflow-hidden shadow-xl border"
                    style={{ borderColor: BORDER }}
                >
                    <div className="pt-12 px-10">
                        <div className="flex justify-center mb-6">
                            <div className="h-24 w-24 rounded-full flex items-center justify-center" style={{ backgroundColor: `${GOLD}18` }}>
                                <CheckCircle2 className="h-12 w-12" style={{ color: GOLD }} />
                            </div>
                        </div>
                        <h2 className="text-3xl font-bold mb-3" style={{ fontFamily: "'Playfair Display', Georgia, serif", color: "#1A1A1A" }}>
                            Request Received!
                        </h2>
                        <p className="leading-relaxed mb-8" style={{ color: "#6B6560", fontFamily: "'Inter', sans-serif" }}>
                            Thank you for reaching out. Our design experts will contact you within 24 hours to discuss your dream project.
                        </p>
                    </div>
                    <div className="pb-12 px-10">
                        <button
                            onClick={() => router.push("/")}
                            className="w-full py-4 rounded-full font-semibold text-white transition-all hover:opacity-90"
                            style={{ backgroundColor: GOLD, fontFamily: "'Inter', sans-serif" }}
                        >
                            Back to Website
                        </button>
                    </div>
                </motion.div>
            </div>
        );
    }

    return (
        <div className="min-h-screen flex items-center justify-center py-20 px-4" style={{ backgroundColor: IVORY }}>
            <div className="max-w-4xl w-full grid md:grid-cols-5 bg-white rounded-3xl shadow-xl overflow-hidden border" style={{ borderColor: BORDER }}>

                {/* Left Sidebar — Dark Espresso with Gold Accent */}
                <div
                    className="md:col-span-2 p-10 flex flex-col justify-between relative overflow-hidden"
                    style={{ backgroundColor: DARK, borderLeft: `4px solid ${GOLD}` }}
                >
                    {/* Decorative glow */}
                    <div className="absolute -top-20 -right-20 h-48 w-48 rounded-full pointer-events-none" style={{ backgroundColor: `${GOLD}12`, filter: "blur(40px)" }} />
                    <div className="absolute -bottom-16 -left-16 h-48 w-48 rounded-full pointer-events-none" style={{ backgroundColor: `${GOLD}08`, filter: "blur(40px)" }} />

                    <div className="relative z-10 space-y-10">
                        {/* Heading */}
                        <div>
                            <div className="flex items-center gap-3 mb-6">
                                <div className="h-px w-8" style={{ backgroundColor: GOLD }} />
                                <span className="text-xs font-semibold tracking-[0.2em] uppercase" style={{ color: GOLD, fontFamily: "'Inter', sans-serif" }}>
                                    Free Consultation
                                </span>
                            </div>
                            <h1
                                className="text-3xl font-bold leading-snug"
                                style={{ fontFamily: "'Playfair Display', Georgia, serif", color: GOLD }}
                            >
                                Let&apos;s Create Your Dream Space
                            </h1>
                            <p className="mt-4 text-sm leading-relaxed" style={{ color: "#A89880", fontFamily: "'Inter', sans-serif" }}>
                                Book a complimentary design consultation with our experts and begin your transformation journey.
                            </p>
                        </div>

                        {/* Benefits */}
                        <div className="space-y-5">
                            {[
                                "Free 30-minute consultation session",
                                "Custom design proposal for your space",
                                "3D visualization preview included",
                                "Dedicated project manager assigned",
                            ].map((item, i) => (
                                <div key={i} className="flex items-start gap-3">
                                    <div className="h-5 w-5 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5" style={{ backgroundColor: `${GOLD}25` }}>
                                        <CheckCircle2 className="h-3.5 w-3.5" style={{ color: GOLD }} />
                                    </div>
                                    <p className="text-sm" style={{ color: "#C8B89A", fontFamily: "'Inter', sans-serif" }}>{item}</p>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Bottom info */}
                    <div className="relative z-10 mt-10 pt-8" style={{ borderTop: `1px solid #2A1A0E` }}>
                        <p className="text-xs" style={{ color: "#6B5A48", fontFamily: "'Inter', sans-serif" }}>
                            Urban House Design · Indore, MP
                        </p>
                        <p className="text-xs mt-1" style={{ color: GOLD, fontFamily: "'Inter', sans-serif" }}>
                            +91 9098859672
                        </p>
                    </div>
                </div>

                {/* Right — Form Section */}
                <div className="md:col-span-3 p-10 md:p-14" style={{ backgroundColor: IVORY }}>
                    <div className="mb-8">
                        <span className="text-xs font-semibold tracking-[0.2em] uppercase block mb-3" style={{ color: GOLD, fontFamily: "'Inter', sans-serif" }}>
                            Book Now
                        </span>
                        <h2 className="text-2xl font-bold" style={{ fontFamily: "'Playfair Display', Georgia, serif", color: "#1A1A1A" }}>
                            Tell Us About Your Project
                        </h2>
                    </div>
                    <ConsultationForm
                        tenantId="uhd-design"
                        storeId="uhd-design"
                        customer={customer}
                        onSuccess={() => setIsSuccess(true)}
                    />
                    <p className="mt-8 text-center text-xs" style={{ color: "#A89880", fontFamily: "'Inter', sans-serif" }}>
                        By submitting, you agree to our contact terms and privacy policy.
                    </p>
                </div>
            </div>
        </div>
    );
}

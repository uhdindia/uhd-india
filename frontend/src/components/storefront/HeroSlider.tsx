"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { HeroSlide } from "@/types/website";

interface HeroSliderProps {
    slides: HeroSlide[];
    primaryColor?: string;
    tenantId?: string;
}

export default function HeroSlider(_props: HeroSliderProps) {
    const [ready, setReady] = useState(false);

    useEffect(() => {
        const t = setTimeout(() => setReady(true), 80);
        return () => clearTimeout(t);
    }, []);

    return (
        <>
            <style>{`
                @keyframes imgZoom {
                    from { transform: scale(1.06); }
                    to   { transform: scale(1.01); }
                }
                @keyframes fadeUp {
                    from { opacity: 0; transform: translateY(28px); }
                    to   { opacity: 1; transform: translateY(0); }
                }
                @keyframes fadeIn {
                    from { opacity: 0; }
                    to   { opacity: 1; }
                }

                .hero-h1  { opacity:0; animation: fadeUp 1s cubic-bezier(0.16,1,0.3,1) forwards; animation-delay:.25s; }
                .hero-sub { opacity:0; animation: fadeUp .9s cubic-bezier(0.16,1,0.3,1) forwards; animation-delay:.5s; }
                .hero-cta { opacity:0; animation: fadeIn .8s ease forwards; animation-delay:.75s; }
                .hero-img-anim { animation: imgZoom 14s ease-out forwards; width:100%; height:100%; object-fit:cover; object-position:center center; display:block; }

                .btn-primary {
                    background:#1A1A1A; color:#F5F1EB; border:none;
                    padding:14px 28px; font-family:'Inter',sans-serif;
                    font-size:.72rem; font-weight:600; letter-spacing:.18em;
                    text-transform:uppercase; cursor:pointer; white-space:nowrap;
                    transition:background .3s ease,transform .3s ease; display:inline-block;
                }
                .btn-primary:hover { background:#C6A87D; transform:translateY(-2px); }

                .btn-outline {
                    background:transparent; border:1px solid #1A1A1A; color:#1A1A1A;
                    padding:13px 28px; font-family:'Inter',sans-serif;
                    font-size:.72rem; font-weight:500; letter-spacing:.18em;
                    text-transform:uppercase; cursor:pointer; white-space:nowrap;
                    transition:all .3s ease; display:inline-block;
                }
                .btn-outline:hover { border-color:#C6A87D; color:#C6A87D; transform:translateY(-2px); }

                /* ── DESKTOP: split layout ── */
                .hero-section {
                    display:flex; width:100%; min-height:100vh;
                    background:#F5F1EB; position:relative; overflow:hidden;
                }
                .hero-left {
                    flex:0 0 48%;
                    display:flex; flex-direction:column; justify-content:center;
                    padding: clamp(90px,12vh,130px) clamp(40px,5vw,88px) 80px clamp(40px,6vw,100px);
                    position:relative; z-index:2;
                }
                .hero-right {
                    flex:0 0 52%; position:relative; overflow:hidden;
                }
                /* mobile bg layers — hidden on desktop */
                .hero-mob-bg, .hero-mob-overlay { display:none; }

                /* ── MOBILE ── */
                @media (max-width:768px) {
                    .hero-section {
                        flex-direction:column; min-height:unset;
                        background:#111 !important;
                        align-items:stretch;
                    }
                    .hero-left {
                        flex:none; width:100%;
                        padding:80px 24px 44px !important;
                        justify-content:center !important;
                        align-items:center !important;
                        text-align:center !important;
                        min-height:580px;
                        height:78svh;
                        max-height:700px;
                        z-index:3;
                    }
                    .hero-right { display:none !important; }

                    /* real DOM elements for bg image + overlay */
                    .hero-mob-bg {
                        display:block !important;
                        position:absolute; inset:0; z-index:0;
                        background:url('/hero-main.jpg') center 45% / cover no-repeat;
                        animation:imgZoom 14s ease-out forwards;
                    }
                    .hero-mob-overlay {
                        display:block !important;
                        position:absolute; inset:0; z-index:1;
                        background:linear-gradient(to top, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0.38) 55%, rgba(0,0,0,0.12) 100%);
                    }

                    /* white text on dark overlay */
                    .hero-h1  { color:#fff !important; }
                    .hero-sub { color:rgba(255,255,255,0.78) !important; }
                    .hero-h1-text em { color:#C6A87D !important; }

                    /* smaller heading on mobile */
                    .hero-h1-text { font-size:clamp(1.85rem,7vw,2.5rem) !important; line-height:1.12 !important; }
                    .hero-h1 { max-width:100% !important; text-align:center !important; }
                    .hero-sub { max-width:100% !important; text-align:center !important; }

                    /* white buttons on mobile — side by side centered */
                    .btn-primary { background:#fff !important; color:#111 !important; padding:12px 22px !important; font-size:.64rem !important; border-radius:4px !important; }
                    .btn-outline { border-color:rgba(255,255,255,0.65) !important; color:#fff !important; padding:11px 22px !important; font-size:.64rem !important; border-radius:4px !important; }

                    .hero-sub-text { font-size:.83rem !important; line-height:1.72 !important; }
                    .hero-cta { flex-direction:row !important; gap:.75rem !important; justify-content:center !important; }
                }
            `}</style>

            <section className="hero-section">

                {/* ─── Mobile bg image + overlay (real DOM elements, reliable) ─── */}
                <div className="hero-mob-bg" />
                <div className="hero-mob-overlay" />

                {/* ─── LEFT: Text ─── */}
                <div className="hero-left">
                    {ready && (
                        <h1 className="hero-h1" style={{
                            fontFamily: "'Playfair Display', Georgia, serif",
                            fontSize: "clamp(3rem, 4.5vw, 5rem)",
                            fontWeight: 700, lineHeight: 1.06,
                            letterSpacing: "-0.02em", color: "#1A1A1A",
                            marginBottom: "1.4rem", maxWidth: 520,
                        }}>
                            <span className="hero-h1-text">
                                Designing Spaces<br />
                                That Define<br />
                                <em style={{ fontStyle: "italic", color: "#C6A87D" }}>Modern Luxury</em>
                            </span>
                        </h1>
                    )}

                    {ready && (
                        <p className="hero-sub hero-sub-text" style={{
                            fontFamily: "'Inter', sans-serif",
                            fontSize: "clamp(0.88rem, 1.1vw, 0.98rem)",
                            color: "#6B6B6B", lineHeight: 1.8,
                            maxWidth: 380, marginBottom: "2rem", fontWeight: 400,
                        }}>
                            End-to-end interior solutions crafted with precision,
                            transparency, and timeless aesthetics — for homes and
                            workspaces that inspire.
                        </p>
                    )}

                    {ready && (
                        <div className="hero-cta" style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
                            <Link href="/estimate">
                                <button className="btn-primary">Get Estimate</button>
                            </Link>
                            <Link href="/contact">
                                <button className="btn-outline">Book Consultation</button>
                            </Link>
                        </div>
                    )}
                </div>

                {/* ─── RIGHT: Image (desktop only) ─── */}
                <div className="hero-right">
                    <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to right, #F5F1EB 0%, rgba(245,241,235,0.35) 22%, transparent 50%)", zIndex: 1, pointerEvents: "none" }} />
                    <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to top, rgba(245,241,235,0.6) 0%, transparent 30%)", zIndex: 1, pointerEvents: "none" }} />
                    <img
                        className="hero-img-anim"
                        src="/hero-main.jpg"
                        alt="Luxury interior design by UHD"
                    />
                </div>
            </section>
        </>
    );
}

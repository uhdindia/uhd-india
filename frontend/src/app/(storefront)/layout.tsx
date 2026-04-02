"use client";

import Link from "next/link";
import { Menu, Phone, X, User, LogOut, LayoutDashboard, ChevronDown, MapPin, Mail } from "lucide-react";
import { useState, useEffect, useRef, Suspense } from "react";
import { usePublicWebsiteConfig, usePublicCustomPages } from "@/hooks/useWebsiteConfig";
import { StorefrontAuthDialog } from "@/components/storefront/StorefrontAuthDialog";
import { useSearchParams, useRouter } from "next/navigation";

const GOLD = "#C5A46D";
const DARK = "#1C1209";
const IVORY = "#F5F1E8";

export default function StorefrontLayout({ children }: { children: React.ReactNode }) {
    return (
        <Suspense fallback={
            <div className="flex flex-col items-center justify-center min-h-screen" style={{ backgroundColor: IVORY }}>
                <div className="h-10 w-10 border-4 border-t-transparent rounded-full animate-spin" style={{ borderColor: `${GOLD} transparent transparent transparent` }}></div>
                <p className="mt-4 font-medium" style={{ color: "#6B6560", fontFamily: "'Inter', sans-serif" }}>Loading...</p>
            </div>
        }>
            <StorefrontLayoutInner>{children}</StorefrontLayoutInner>
        </Suspense>
    );
}

function StorefrontLayoutInner({ children }: { children: React.ReactNode }) {
    const searchParams = useSearchParams();
    const { config, loading } = usePublicWebsiteConfig();
    const { customPages } = usePublicCustomPages();

    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [scrolled, setScrolled] = useState(false);
    const [authOpen, setAuthOpen] = useState(false);
    const [authTab, setAuthTab] = useState<"login" | "signup">("login");
    const router = useRouter();
    const [user, setUser] = useState<{ email: string; name: string; phone?: string } | null>(null);
    const [accountMenuOpen, setAccountMenuOpen] = useState(false);
    const accountMenuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const checkUser = () => {
            const stored = localStorage.getItem("storefront_user");
            if (stored) {
                try { setUser(JSON.parse(stored)); } catch { setUser(null); }
            } else { setUser(null); }
        };
        checkUser();
        window.addEventListener("storage", checkUser);
        return () => window.removeEventListener("storage", checkUser);
    }, []);

    const handleLogout = () => {
        localStorage.removeItem("storefront_user");
        setUser(null);
        setAccountMenuOpen(false);
        window.dispatchEvent(new Event("storage"));
        router.push("/");
    };

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
                setAccountMenuOpen(false);
            }
        };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, []);

    useEffect(() => {
        if (searchParams.get("openAuth") === "true") setAuthOpen(true);
    }, [searchParams]);

    useEffect(() => {
        const handleScroll = () => setScrolled(window.scrollY > 20);
        window.addEventListener("scroll", handleScroll);
        return () => window.removeEventListener("scroll", handleScroll);
    }, []);

    useEffect(() => {
        if (!config) return;
        if (config.faviconUrl) {
            document.querySelectorAll("link[rel*='icon']").forEach(l => l.remove());
            const link = document.createElement('link');
            link.rel = 'icon';
            link.href = config.faviconUrl;
            document.head.appendChild(link);
        }
        document.documentElement.style.setProperty('--primary', GOLD);
        document.documentElement.style.setProperty('--secondary', DARK);
        document.documentElement.style.setProperty('--accent', GOLD);
        document.documentElement.style.setProperty('--button-radius', '999px');
        document.documentElement.style.setProperty('--background', IVORY);
        document.documentElement.style.setProperty('--font-family', "'Playfair Display', Georgia, serif");
    }, [config]);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen" style={{ backgroundColor: IVORY }}>
                <div className="h-10 w-10 border-4 border-t-transparent rounded-full animate-spin" style={{ borderColor: `${GOLD} transparent transparent transparent` }}></div>
                <p className="mt-4 font-medium" style={{ color: "#6B6560", fontFamily: "'Inter', sans-serif" }}>Loading...</p>
            </div>
        );
    }

    if (!config) return <>{children}</>;

    const brandName = (config?.headerTitle?.trim() || config?.brandName?.trim()) || "Urban House Design";
    const phone = config?.phone || "+91 9098859672";
    const email = config?.email || "uhdcare@gmail.com";
    const footerText = config?.footerText || "Your one-stop solution for architecture, interior design, 3D visualization, and construction.";

    const coreNavLinks = [
        { name: "Home", href: "/" },
        { name: "Services", href: "/#services" },
        { name: "Portfolio", href: "/portfolio" },
        { name: "About", href: "/about" },
        { name: "Contact", href: "/contact" },
    ];
    const customPageLinks = customPages.map((page) => ({ name: page.title, href: `/${page.slug}` }));
    const navLinks = [...coreNavLinks, ...customPageLinks];

    return (
        <div className="flex min-h-screen flex-col" style={{ backgroundColor: IVORY, fontFamily: "'Inter', sans-serif" }}>
            {/* NAVBAR */}
            <header
                className={`fixed top-0 z-50 w-full transition-all duration-300 ${scrolled ? "shadow-md" : "shadow-sm"}`}
                style={{ backgroundColor: IVORY, borderBottom: `1px solid #E5E0D8` }}
            >
                <div className="container mx-auto flex items-center justify-between px-6 md:px-12 h-[60px]">
                    {/* Logo */}
                    <Link href="/" className="flex items-center gap-3 group flex-shrink-0">
                        <img
                            src={config?.logoUrl || "/logo.png"}
                            alt={brandName}
                            className="transition-transform duration-300 group-hover:scale-105"
                            style={{ height: "54px", width: "200px", objectFit: "cover", objectPosition: "20% center" }}
                        />
                    </Link>

                    {/* Desktop Nav */}
                    <nav className="hidden md:flex items-center gap-8">
                        {navLinks.map((link) => (
                            <Link
                                key={link.name}
                                href={link.href}
                                className="text-sm font-medium transition-colors duration-200"
                                style={{ color: "#1A1A1A", fontFamily: "'Inter', sans-serif" }}
                                onMouseEnter={e => (e.currentTarget.style.color = GOLD)}
                                onMouseLeave={e => (e.currentTarget.style.color = "#1A1A1A")}
                            >
                                {link.name}
                            </Link>
                        ))}
                    </nav>

                    {/* Right: auth + CTA */}
                    <div className="flex items-center gap-3">
                        {/* Mobile hamburger */}
                        <button
                            className="md:hidden p-2 rounded-lg transition-colors"
                            style={{ color: "#1A1A1A" }}
                            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                            aria-label="Toggle menu"
                        >
                            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                        </button>

                        {user ? (
                            <div className="hidden md:flex items-center gap-2" ref={accountMenuRef}>
                                <Link href="/my-dashboard">
                                    <button
                                        className="flex items-center gap-1.5 text-sm font-medium px-3 py-1.5 rounded-lg transition-colors"
                                        style={{ color: "#1A1A1A" }}
                                        onMouseEnter={e => (e.currentTarget.style.color = GOLD)}
                                        onMouseLeave={e => (e.currentTarget.style.color = "#1A1A1A")}
                                    >
                                        <LayoutDashboard className="h-4 w-4" />
                                        My Dashboard
                                    </button>
                                </Link>
                                <div className="relative">
                                    <button
                                        onClick={() => setAccountMenuOpen(v => !v)}
                                        className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-sm transition-colors"
                                        style={{ color: "#1A1A1A" }}
                                    >
                                        <div
                                            className="h-7 w-7 rounded-full flex items-center justify-center font-bold text-xs text-white"
                                            style={{ backgroundColor: GOLD }}
                                        >
                                            {user.name?.charAt(0)?.toUpperCase() || "U"}
                                        </div>
                                        <ChevronDown className="h-3.5 w-3.5" />
                                    </button>
                                    {accountMenuOpen && (
                                        <div
                                            className="absolute right-0 top-full mt-2 w-56 rounded-xl shadow-lg z-50 py-1 overflow-hidden border"
                                            style={{ backgroundColor: "#FFFFFF", borderColor: "#E5E0D8" }}
                                        >
                                            <div className="px-4 py-3 border-b" style={{ borderColor: "#E5E0D8" }}>
                                                <p className="text-sm font-semibold truncate" style={{ color: "#1A1A1A" }}>{user.name}</p>
                                                <p className="text-xs truncate mt-0.5" style={{ color: "#6B6560" }}>{user.email}</p>
                                            </div>
                                            <Link href="/my-dashboard" onClick={() => setAccountMenuOpen(false)}>
                                                <button className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm transition-colors hover:bg-[#F5F1E8]" style={{ color: "#1A1A1A" }}>
                                                    <LayoutDashboard className="h-4 w-4" style={{ color: "#6B6560" }} />
                                                    My Dashboard
                                                </button>
                                            </Link>
                                            <button
                                                onClick={handleLogout}
                                                className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors"
                                            >
                                                <LogOut className="h-4 w-4" />
                                                Logout
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        ) : (
                            <Link href="/customer-login" className="hidden md:block">
                                <button
                                    className="text-sm font-medium px-4 py-2 transition-colors"
                                    style={{ color: "#6B6560" }}
                                    onMouseEnter={e => (e.currentTarget.style.color = GOLD)}
                                    onMouseLeave={e => (e.currentTarget.style.color = "#6B6560")}
                                >
                                    Login
                                </button>
                            </Link>
                        )}

                        <Link href="/book-consultation" className="hidden md:block">
                            <button
                                className="px-6 py-2.5 rounded-full text-sm font-semibold border-2 transition-all duration-300 hover:text-white"
                                style={{ borderColor: GOLD, color: GOLD }}
                                onMouseEnter={e => { e.currentTarget.style.backgroundColor = GOLD; e.currentTarget.style.color = "#fff"; }}
                                onMouseLeave={e => { e.currentTarget.style.backgroundColor = "transparent"; e.currentTarget.style.color = GOLD; }}
                            >
                                Book Consultation
                            </button>
                        </Link>
                    </div>
                </div>

                {/* Mobile Menu */}
                <div
                    className={`md:hidden overflow-hidden transition-all duration-300 ease-in-out border-t`}
                    style={{
                        maxHeight: mobileMenuOpen ? "500px" : "0px",
                        opacity: mobileMenuOpen ? 1 : 0,
                        backgroundColor: IVORY,
                        borderColor: "#E5E0D8"
                    }}
                >
                    <nav className="flex flex-col p-6 gap-0">
                        {navLinks.map((link) => (
                            <Link
                                key={link.name}
                                href={link.href}
                                className="py-3 text-base font-medium border-b transition-colors"
                                style={{ color: "#1A1A1A", borderColor: "#E5E0D8" }}
                                onClick={() => setMobileMenuOpen(false)}
                            >
                                {link.name}
                            </Link>
                        ))}
                        {user ? (
                            <div className="flex flex-col gap-2 mt-5">
                                <Link href="/my-dashboard" onClick={() => setMobileMenuOpen(false)}>
                                    <button className="w-full flex items-center gap-2 py-2 text-base font-medium" style={{ color: "#1A1A1A" }}>
                                        <LayoutDashboard className="h-4 w-4" /> My Dashboard
                                    </button>
                                </Link>
                                <button onClick={() => { handleLogout(); setMobileMenuOpen(false); }} className="w-full flex items-center gap-2 py-2 text-base font-medium text-red-600">
                                    <LogOut className="h-4 w-4" /> Logout
                                </button>
                            </div>
                        ) : (
                            <div className="flex flex-col gap-3 mt-5">
                                <Link href="/customer-login" onClick={() => setMobileMenuOpen(false)}>
                                    <button className="w-full py-3 rounded-full border-2 font-semibold text-sm" style={{ borderColor: "#E5E0D8", color: "#1A1A1A" }}>
                                        Login
                                    </button>
                                </Link>
                            </div>
                        )}
                        <div className="flex flex-col gap-3 mt-4">
                            <Link href="/estimate" onClick={() => setMobileMenuOpen(false)}>
                                <button className="w-full py-3 rounded-full font-semibold text-sm text-white" style={{ backgroundColor: GOLD }}>
                                    Get Estimate
                                </button>
                            </Link>
                            <Link href="/book-consultation" onClick={() => setMobileMenuOpen(false)}>
                                <button className="w-full py-3 rounded-full font-semibold text-sm border-2" style={{ borderColor: GOLD, color: GOLD }}>
                                    Book Consultation
                                </button>
                            </Link>
                        </div>
                    </nav>
                </div>
            </header>

            <main className="flex-1 pt-[60px]">{children}</main>

            {/* FOOTER */}
            <footer style={{ backgroundColor: DARK }}>
                <div className="container mx-auto px-6 md:px-12 pt-16 pb-8">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-12 pb-12" style={{ borderBottom: `1px solid ${GOLD}33` }}>
                        {/* Col 1: Brand */}
                        <div className="space-y-5">
                            <img src={config?.logoUrl || "/logo.png"} alt={brandName} className="h-14 w-auto object-contain" />
                            <p className="text-sm leading-relaxed max-w-xs" style={{ color: "#A89880" }}>{footerText}</p>
                            {/* Social icons */}
                            <div className="flex gap-3">
                                {/* Instagram */}
                                <a href="https://www.instagram.com/urbanhousedesigns?igsh=d3RnenR6ajAwZGQ%3D" target="_blank" rel="noopener noreferrer"
                                    className="h-9 w-9 rounded-full flex items-center justify-center transition-all duration-200" style={{ backgroundColor: "#2A1A0E" }}
                                    onMouseEnter={e => (e.currentTarget.style.backgroundColor = GOLD)}
                                    onMouseLeave={e => (e.currentTarget.style.backgroundColor = "#2A1A0E")}
                                    aria-label="Instagram">
                                    <svg className="h-4 w-4" fill="#E8DCC8" viewBox="0 0 24 24"><path d="M12.315 2c2.43 0 2.784.013 3.808.06 1.064.049 1.791.218 2.427.465a4.902 4.902 0 011.772 1.153 4.902 4.902 0 011.153 1.772c.247.636.416 1.363.465 2.427.048 1.067.06 1.407.06 4.123v.08c0 2.643-.012 2.987-.06 4.043-.049 1.064-.218 1.791-.465 2.427a4.902 4.902 0 01-1.153 1.772 4.902 4.902 0 01-1.772 1.153c-.636.247-1.363.416-2.427.465-1.067.048-1.407.06-4.123.06h-.08c-2.643 0-2.987-.012-4.043-.06-1.064-.049-1.791-.218-2.427-.465a4.902 4.902 0 01-1.772-1.153 4.902 4.902 0 01-1.153-1.772c-.247-.636-.416-1.363-.465-2.427-.047-1.024-.06-1.379-.06-3.808v-.63c0-2.43.013-2.784.06-3.808.049-1.064.218-1.791.465-2.427a4.902 4.902 0 011.153-1.772 4.902 4.902 0 011.772-1.153c.636-.247 1.363-.416 2.427-.465 1.067-.047 1.407-.06 4.123-.06h.08zm-.081 1.802h-.468c-2.456 0-2.784.011-3.807.058-.975.045-1.504.207-1.857.344-.467.182-.8.398-1.15.748-.35.35-.566.683-.748 1.15-.137.353-.3.882-.344 1.857-.047 1.023-.058 1.351-.058 3.807v.468c0 2.456.011 2.784.058 3.807.045.975.207 1.504.344 1.857.182.466.399.8.748 1.15.35.35.683.566 1.15.748.353.137.882.3 1.857.344 1.054.048 1.37.058 4.041.058h.08c2.597 0 2.917-.01 3.96-.058.976-.045 1.505-.207 1.858-.344.466-.182.8-.398 1.15-.748.35-.35.566-.683.748-1.15.137-.353.3-.882.344-1.857.048-1.055.058-1.37.058-4.041v-.08c0-2.597-.01-2.917-.058-3.96-.045-.976-.207-1.505-.344-1.858a3.097 3.097 0 00-.748-1.15 3.098 3.098 0 00-1.15-.748c-.353-.137-.882-.3-1.857-.344-1.023-.047-1.351-.058-3.807-.058zM12 6.865a5.135 5.135 0 110 10.27 5.135 5.135 0 010-10.27zm0 1.802a3.333 3.333 0 100 6.666 3.333 3.333 0 000-6.666zm5.338-3.205a1.2 1.2 0 110 2.4 1.2 1.2 0 010-2.4z" /></svg>
                                </a>
                                {/* Facebook */}
                                <a href="https://www.facebook.com/people/Urban-House-Design/61577371624838/" target="_blank" rel="noopener noreferrer"
                                    className="h-9 w-9 rounded-full flex items-center justify-center transition-all duration-200" style={{ backgroundColor: "#2A1A0E" }}
                                    onMouseEnter={e => (e.currentTarget.style.backgroundColor = GOLD)}
                                    onMouseLeave={e => (e.currentTarget.style.backgroundColor = "#2A1A0E")}
                                    aria-label="Facebook">
                                    <svg className="h-4 w-4" fill="#E8DCC8" viewBox="0 0 24 24"><path fillRule="evenodd" d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" clipRule="evenodd" /></svg>
                                </a>
                                {/* WhatsApp */}
                                <a href="https://api.whatsapp.com/send/?phone=919098859672&text=Hello%2C+I+am+interested+in+your+services&type=phone_number&app_absent=0" target="_blank" rel="noopener noreferrer"
                                    className="h-9 w-9 rounded-full flex items-center justify-center transition-all duration-200" style={{ backgroundColor: "#2A1A0E" }}
                                    onMouseEnter={e => (e.currentTarget.style.backgroundColor = GOLD)}
                                    onMouseLeave={e => (e.currentTarget.style.backgroundColor = "#2A1A0E")}
                                    aria-label="WhatsApp">
                                    <svg className="h-4 w-4" fill="#E8DCC8" viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                                </a>
                            </div>
                        </div>

                        {/* Col 2: Services */}
                        <div>
                            <h4 className="font-semibold text-sm mb-6 uppercase tracking-widest" style={{ color: GOLD, fontFamily: "'Inter', sans-serif" }}>Services</h4>
                            <ul className="space-y-3">
                                {["Architecture", "Interior Design", "3D Elevation", "House Planning", "Renovation", "Construction"].map(s => (
                                    <li key={s}>
                                        <Link href="/#services" className="text-sm transition-colors" style={{ color: "#A89880" }}
                                            onMouseEnter={e => (e.currentTarget.style.color = GOLD)}
                                            onMouseLeave={e => (e.currentTarget.style.color = "#A89880")}
                                        >{s}</Link>
                                    </li>
                                ))}
                            </ul>
                        </div>

                        {/* Col 3: Quick Links */}
                        <div>
                            <h4 className="font-semibold text-sm mb-6 uppercase tracking-widest" style={{ color: GOLD, fontFamily: "'Inter', sans-serif" }}>Quick Links</h4>
                            <ul className="space-y-3">
                                {[
                                    { name: "Home", href: "/" },
                                    { name: "Portfolio", href: "/portfolio" },
                                    { name: "About Us", href: "/about" },
                                    { name: "Contact", href: "/contact" },
                                    { name: "Book Consultation", href: "/book-consultation" },
                                    { name: "Get Estimate", href: "/estimate" },
                                ].map(link => (
                                    <li key={link.name}>
                                        <Link href={link.href} className="text-sm transition-colors" style={{ color: "#A89880" }}
                                            onMouseEnter={e => (e.currentTarget.style.color = GOLD)}
                                            onMouseLeave={e => (e.currentTarget.style.color = "#A89880")}
                                        >{link.name}</Link>
                                    </li>
                                ))}
                            </ul>
                        </div>

                        {/* Col 4: Contact */}
                        <div>
                            <h4 className="font-semibold text-sm mb-6 uppercase tracking-widest" style={{ color: GOLD, fontFamily: "'Inter', sans-serif" }}>Contact</h4>
                            <ul className="space-y-4">
                                <li className="flex items-start gap-3">
                                    <MapPin className="h-4 w-4 mt-0.5 flex-shrink-0" style={{ color: GOLD }} />
                                    <span className="text-sm leading-relaxed" style={{ color: "#A89880" }}>
                                        5th floor Shree Vardhan Complex, Near Lemon Tree Hotel, RNT Marg, Indore, MP 452001
                                    </span>
                                </li>
                                <li className="flex items-center gap-3">
                                    <Phone className="h-4 w-4 flex-shrink-0" style={{ color: GOLD }} />
                                    <a href={`tel:${phone}`} className="text-sm transition-colors" style={{ color: "#A89880" }}
                                        onMouseEnter={e => (e.currentTarget.style.color = GOLD)}
                                        onMouseLeave={e => (e.currentTarget.style.color = "#A89880")}
                                    >{phone}</a>
                                </li>
                                <li className="flex items-center gap-3">
                                    <Mail className="h-4 w-4 flex-shrink-0" style={{ color: GOLD }} />
                                    <a href={`mailto:${email}`} className="text-sm transition-colors" style={{ color: "#A89880" }}
                                        onMouseEnter={e => (e.currentTarget.style.color = GOLD)}
                                        onMouseLeave={e => (e.currentTarget.style.color = "#A89880")}
                                    >{email}</a>
                                </li>
                            </ul>
                            <Link href="/book-consultation">
                                <button
                                    className="mt-6 w-full py-3 rounded-full text-sm font-semibold text-white transition-all duration-300 hover:opacity-90"
                                    style={{ backgroundColor: GOLD }}
                                >
                                    Book a Consultation
                                </button>
                            </Link>
                        </div>
                    </div>

                    {/* Bottom bar */}
                    <div className="pt-6 flex flex-col md:flex-row justify-between items-center gap-3">
                        <p className="text-xs" style={{ color: "#6B5A48" }}>
                            © {new Date().getFullYear()} Urban House Design. All rights reserved.
                        </p>
                        <div className="flex gap-6">
                            <a href="#" className="text-xs transition-colors" style={{ color: "#6B5A48" }}
                                onMouseEnter={e => (e.currentTarget.style.color = GOLD)}
                                onMouseLeave={e => (e.currentTarget.style.color = "#6B5A48")}
                            >Privacy Policy</a>
                            <a href="#" className="text-xs transition-colors" style={{ color: "#6B5A48" }}
                                onMouseEnter={e => (e.currentTarget.style.color = GOLD)}
                                onMouseLeave={e => (e.currentTarget.style.color = "#6B5A48")}
                            >Terms of Service</a>
                        </div>
                    </div>
                </div>
            </footer>

            <StorefrontAuthDialog
                open={authOpen}
                onOpenChange={setAuthOpen}
                defaultTab={authTab}
                tenantId="uhd-design"
            />
        </div>
    );
}

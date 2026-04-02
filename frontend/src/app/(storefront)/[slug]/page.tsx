"use client";

import { useEffect, useState, use } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2 } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import { useScrollAnimation } from "@/hooks/useScrollAnimation";
import type { CustomPage } from "@/types/website";

interface CustomPageViewProps {
    params: Promise<{ slug: string }>;
}

export default function CustomPageView({ params }: CustomPageViewProps) {
    const { slug } = use(params);
    const [page, setPage] = useState<CustomPage | null>(null);
    const [primaryColor, setPrimaryColor] = useState("#ea580c");
    const [loading, setLoading] = useState(true);
    const [notFound, setNotFound] = useState(false);

    useScrollAnimation([loading]);

    useEffect(() => {
        let isMounted = true;

        const loadPage = async () => {
            try {
                const supabase = getSupabase();

                // Fetch theme config
                const { data: configData } = await supabase
                    .from("website_config")
                    .select("theme")
                    .eq("id", "main")
                    .single();

                if (isMounted && configData?.theme?.primaryColor) {
                    setPrimaryColor(configData.theme.primaryColor);
                }

                // Fetch custom page by slug
                const { data: pageData, error } = await supabase
                    .from("custom_pages")
                    .select("*")
                    .eq("slug", slug)
                    .eq("is_published", true)
                    .single();

                if (error || !pageData) {
                    if (isMounted) { setNotFound(true); setLoading(false); }
                    return;
                }

                if (isMounted) {
                    setPage({
                        id: pageData.id,
                        title: pageData.title,
                        slug: pageData.slug,
                        heading: pageData.heading,
                        description: pageData.description,
                        imageUrl: pageData.image_url,
                        showInNav: pageData.show_in_nav,
                        isPublished: pageData.is_published,
                        order: pageData.sort_order,
                    });
                    setLoading(false);
                }
            } catch (error) {
                console.error("Error loading custom page:", error);
                if (isMounted) { setNotFound(true); setLoading(false); }
            }
        };

        loadPage();
        return () => { isMounted = false; };
    }, [slug]);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen pt-20 bg-gray-50">
                <Loader2 className="h-10 w-10 animate-spin text-primary mb-4" />
                <p className="text-gray-500 font-medium">Loading...</p>
            </div>
        );
    }

    if (notFound || !page) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen pt-20 text-center px-4 bg-gray-50">
                <h1 className="text-4xl font-bold mb-4 text-gray-900">Page Not Found</h1>
                <p className="text-gray-600 max-w-md">The page you&apos;re looking for doesn&apos;t exist or has been unpublished.</p>
                <Link href="/">
                    <Button className="mt-6" variant="outline">
                        <ArrowLeft className="h-4 w-4 mr-2" />
                        Back to Home
                    </Button>
                </Link>
            </div>
        );
    }

    return (
        <div className="flex flex-col min-h-screen">
            {/* Hero Header */}
            <section className="py-24 bg-gray-50">
                <div className="container mx-auto px-4 max-w-5xl">
                    <h1
                        className="text-5xl md:text-6xl font-bold leading-tight opacity-0 translate-y-8 transition-all duration-700"
                        style={{ color: primaryColor }}
                        data-scroll-animate
                    >
                        {page.heading || page.title}
                    </h1>
                </div>
            </section>

            {/* Page Content */}
            <section className="py-20">
                <div className="container mx-auto px-4 max-w-5xl">
                    <div
                        className={`grid ${page.imageUrl ? "md:grid-cols-2" : "md:grid-cols-1"} gap-16 items-start opacity-0 translate-y-8 transition-all duration-700`}
                        data-scroll-animate
                    >
                        <div className="space-y-6">
                            <p className="text-gray-600 text-lg leading-relaxed whitespace-pre-line">
                                {page.description}
                            </p>
                        </div>
                        {page.imageUrl && (
                            <div className="relative h-[400px] md:h-[500px] rounded-3xl overflow-hidden shadow-2xl">
                                <img
                                    src={page.imageUrl}
                                    alt={page.title}
                                    className="w-full h-full object-cover"
                                />
                            </div>
                        )}
                    </div>
                </div>
            </section>

            <style jsx global>{`
                [data-scroll-animate] {
                    opacity: 0;
                    transform: translateY(30px);
                }
                [data-scroll-animate].scroll-animate-active {
                    opacity: 1;
                    transform: translateY(0);
                }
            `}</style>
        </div>
    );
}

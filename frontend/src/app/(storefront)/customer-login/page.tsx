"use client";

import { useSearchParams } from "next/navigation";
import { usePublicWebsiteConfig } from "@/hooks/useWebsiteConfig";
import { StorefrontAuthForm } from "@/components/storefront/StorefrontAuthForm";
import { Loader2 } from "lucide-react";

export default function StorefrontLoginPage() {
    const searchParams = useSearchParams();
    const next = searchParams.get("next") || undefined;

    const { config: websiteConfig, loading } = usePublicWebsiteConfig();

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
            </div>
        );
    }

    const intent = next?.includes("estimate") ? "estimate" : "dashboard";

    return (
        <StorefrontAuthForm
            tenantSlug="uhd-design"
            intent={intent}
            websiteConfig={websiteConfig}
            redirectUrl={next ?? undefined}
        />
    );
}

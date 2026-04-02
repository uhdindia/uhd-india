"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import {
    ArrowLeft, Package, CheckCircle, Download, Calendar,
    Loader2, Activity, CreditCard, IndianRupee, FileText, FolderOpen,
    Image as ImageIcon, Bell, Wallet, Camera, MapPin,
} from "lucide-react";
import { usePublicWebsiteConfig } from "@/hooks/useWebsiteConfig";
import { useStorefrontOrders } from "@/hooks/useStorefrontOrders";
import { useClientInvoices } from "@/hooks/useClientInvoices";
import { useRouter } from "next/navigation";
import { generateEstimatePDF } from "@/lib/generateEstimatePdf";
import { COMPANY_ID, COMPANY_SLUG } from "@/lib/constants";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

type TabKey = "orders" | "updates" | "files" | "payments";

export default function UserDashboard() {
    const { config } = usePublicWebsiteConfig();
    const router = useRouter();
    const [user, setUser] = useState<{ email: string; name: string; phone?: string; idToken?: string | null } | null>(null);
    const [trackingOrder, setTrackingOrder] = useState<any>(null);
    const [isTrackingOpen, setIsTrackingOpen] = useState(false);
    const [downloadingId, setDownloadingId] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<TabKey>("orders");
    const [designFiles, setDesignFiles] = useState<Array<{ id: string; name: string; url: string; uploadedAt: string | null; phase: string; task: string }>>([]);
    const [filesLoading, setFilesLoading] = useState(false);
    const [siteUpdates, setSiteUpdates] = useState<Array<{ id: string; metadata: any; performed_by_name: string; created_at: string }>>([]);
    const [siteUpdatesLoading, setSiteUpdatesLoading] = useState(false);

    useEffect(() => {
        const storedUser = localStorage.getItem(`storefront_user_${COMPANY_SLUG}`);
        if (storedUser) { setUser(JSON.parse(storedUser)); }
        else { router.push("/customer-login?next=/my-dashboard"); }
    }, [router]);

    const { orders: realOrders, loading } = useStorefrontOrders({
        tenantId: COMPANY_ID, userEmail: user?.email || null, idToken: user?.idToken || null,
    });
    const { invoices, summary: paymentSummary } = useClientInvoices({
        tenantId: COMPANY_ID, userEmail: user?.email || null, idToken: user?.idToken || null,
    });

    const ordersWithProject = realOrders.filter((o: any) => o?.projectSummary);

    // Fetch design files + site updates
    useEffect(() => {
        const projectId = realOrders.find((o: any) => o.projectId)?.projectId;
        if (!projectId || !user) return;
        const emailParam = `&email=${encodeURIComponent(user.email)}`;

        const authHeaders: HeadersInit = user.idToken
            ? { Authorization: `Bearer ${user.idToken}` }
            : {};

        setFilesLoading(true);
        fetch(`/api/my-project-files?projectId=${encodeURIComponent(projectId)}${emailParam}`, { headers: authHeaders })
            .then(r => r.ok ? r.json() : { files: [] })
            .then(data => setDesignFiles(data.files || []))
            .catch(() => setDesignFiles([]))
            .finally(() => setFilesLoading(false));

        setSiteUpdatesLoading(true);
        fetch(`/api/my-project-site-updates?projectId=${encodeURIComponent(projectId)}${emailParam}`, { headers: authHeaders })
            .then(r => r.ok ? r.json() : { updates: [] })
            .then(data => setSiteUpdates(data.updates || []))
            .catch(() => setSiteUpdates([]))
            .finally(() => setSiteUpdatesLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [realOrders, user?.email]);

    const formatDate = (timestamp: any) => {
        if (!timestamp) return "-";
        const d = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
        return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    };
    const formatAmount = (amount: number | undefined) => {
        if (amount === undefined || amount === null) return "-";
        return `₹${amount.toLocaleString("en-IN")}`;
    };
    const handleDownloadEstimate = async (order: any) => {
        setDownloadingId(order.id);
        try {
            await generateEstimatePDF(order.id, config?.brandName || "Company", {
                download: true, uploadToStorage: false, tenantId: order.tenantId || COMPANY_ID,
            });
        } catch { alert("Failed to download estimate PDF"); }
        finally { setDownloadingId(null); }
    };
    const getHealthColor = (h: string) => h === "on_track" ? "bg-green-100 text-green-800" : h === "at_risk" ? "bg-yellow-100 text-yellow-800" : "bg-red-100 text-red-800";
    const getHealthLabel = (h: string) => h === "on_track" ? "On Track" : h === "at_risk" ? "At Risk" : h === "delayed" ? "Delayed" : h;

    const TABS: { key: TabKey; label: string; icon: React.ReactNode }[] = [
        { key: "orders",   label: "My Orders",       icon: <Package className="h-4 w-4" /> },
        { key: "updates",  label: "Updates",          icon: <Bell className="h-4 w-4" /> },
        { key: "files",    label: "Designs & Files",  icon: <FolderOpen className="h-4 w-4" /> },
        { key: "payments", label: "Payments",         icon: <Wallet className="h-4 w-4" /> },
    ];

    return (
        <div className="container mx-auto px-4 py-8 max-w-5xl">
            {/* Header */}
            <div className="mb-8 flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">My Account</h1>
                    <p className="text-gray-500 text-sm mt-1">{user?.email}</p>
                </div>
                <Link href="/">
                    <Button variant="outline" size="sm"><ArrowLeft className="mr-2 h-4 w-4" />Back to Store</Button>
                </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                {/* Sidebar */}
                <div className="md:col-span-1">
                    <Card className="border-none shadow-sm bg-gray-50">
                        <CardContent className="p-4">
                            <div className="flex items-center gap-3 mb-5">
                                <div className="h-12 w-12 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold text-xl">
                                    {user?.name?.charAt(0) || "U"}
                                </div>
                                <div className="min-w-0">
                                    <p className="font-semibold text-gray-900 truncate">{user?.name || "User"}</p>
                                    <p className="text-xs text-gray-500 truncate">{user?.email}</p>
                                </div>
                            </div>
                            <nav className="space-y-1">
                                {TABS.map(tab => (
                                    <Button
                                        key={tab.key}
                                        variant={activeTab === tab.key ? "secondary" : "ghost"}
                                        className={`w-full justify-start font-medium gap-2 ${activeTab === tab.key ? "bg-white shadow-sm" : ""}`}
                                        onClick={() => setActiveTab(tab.key)}
                                    >
                                        {tab.icon}{tab.label}
                                    </Button>
                                ))}
                            </nav>
                        </CardContent>
                    </Card>
                </div>

                {/* Main content */}
                <div className="md:col-span-3 space-y-6">

                    {/* ── MY ORDERS TAB ── */}
                    {activeTab === "orders" && (
                        <Card>
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <Package className="h-5 w-5 text-indigo-600" />Order History
                                </CardTitle>
                                <CardDescription>Your estimate submissions and orders.</CardDescription>
                            </CardHeader>
                            <CardContent>
                                {loading ? (
                                    <div className="text-center py-12 text-gray-400">
                                        <Loader2 className="h-8 w-8 animate-spin mx-auto mb-3" />Loading...
                                    </div>
                                ) : realOrders.length === 0 ? (
                                    <div className="text-center py-12">
                                        <Package className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                                        <h3 className="text-lg font-medium text-gray-900">No orders yet</h3>
                                        <Link href="/estimate">
                                            <Button className="mt-4" style={{ backgroundColor: config?.primaryColor }}>Create New Estimate</Button>
                                        </Link>
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        {realOrders.map((order) => {
                                          const isDirectProject = order.segment === "Project";
                                          const title = isDirectProject
                                            ? (order.plan || "Project")
                                            : (order.plan ? `${order.plan} Plan` : (order.segment || "Estimate"));
                                          return (
                                            <div key={order.id} className="p-4 border rounded-xl hover:bg-gray-50 transition-colors">
                                                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                                                    <div className="space-y-1">
                                                        <div className="flex items-center gap-2">
                                                            <p className="font-semibold text-gray-900">{title}</p>
                                                            {isDirectProject && (
                                                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 font-medium">Active Project</span>
                                                            )}
                                                        </div>
                                                        <p className="text-xs text-gray-400">ID: {order.id.slice(0, 18)}…</p>
                                                        <p className="text-sm text-gray-500">
                                                            {order.carpetArea ? `${order.carpetArea} sqft • ` : ""}
                                                            {formatDate(order.createdAt)}
                                                        </p>
                                                    </div>
                                                    <div className="flex flex-col items-end gap-2 shrink-0">
                                                        <p className="font-bold text-gray-900">{formatAmount(order.totalAmount || order.estimatedAmount)}</p>
                                                        <div className="flex flex-wrap gap-2 justify-end">
                                                            {!isDirectProject && (
                                                                <Button size="sm" variant="outline"
                                                                    onClick={() => handleDownloadEstimate(order)}
                                                                    disabled={downloadingId === order.id}
                                                                    className="text-emerald-600 border-emerald-200 hover:bg-emerald-50"
                                                                >
                                                                    {downloadingId === order.id ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Download className="mr-1 h-3 w-3" />}
                                                                    Download Estimate
                                                                </Button>
                                                            )}
                                                            <Link href="/book-consultation">
                                                                <Button size="sm" variant="outline" className="text-orange-600 border-orange-200 hover:bg-orange-50">
                                                                    <Calendar className="mr-1 h-3 w-3" />Book Consultation
                                                                </Button>
                                                            </Link>
                                                            <Button size="sm" variant="outline"
                                                                onClick={() => { setTrackingOrder(order); setIsTrackingOpen(true); }}
                                                                className="text-indigo-600 border-indigo-200 hover:bg-indigo-50"
                                                            >Track Order</Button>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                          );
                                        })}
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    )}

                    {/* ── UPDATES TAB ── */}
                    {activeTab === "updates" && (
                        <>
                            {ordersWithProject.length === 0 ? (
                                <Card>
                                    <CardContent className="text-center py-16">
                                        <Activity className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                                        <h3 className="text-base font-medium text-gray-900">No active projects yet</h3>
                                        <p className="text-sm text-gray-500 mt-1">Project updates will appear here once your work begins.</p>
                                    </CardContent>
                                </Card>
                            ) : (
                                ordersWithProject.map((order: any) => {
                                    const ps = order.projectSummary;
                                    return (
                                        <Card key={order.id}>
                                            <CardHeader>
                                                <div className="flex items-center justify-between flex-wrap gap-2">
                                                    <CardTitle className="flex items-center gap-2 text-base">
                                                        <Activity className="h-5 w-5 text-blue-600" />
                                                        {order.plan ? `${order.plan} Plan` : (order.segment || "Project")}
                                                    </CardTitle>
                                                    <div className="flex gap-2">
                                                        <Badge className={`text-xs capitalize ${ps.status === "in_progress" ? "bg-blue-100 text-blue-800" : ps.status === "completed" ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-800"}`}>
                                                            {(ps.status || "planning").replace(/_/g, " ")}
                                                        </Badge>
                                                        <Badge className={`text-xs ${getHealthColor(ps.healthStatus || "on_track")}`}>
                                                            {getHealthLabel(ps.healthStatus || "on_track")}
                                                        </Badge>
                                                    </div>
                                                </div>
                                            </CardHeader>
                                            <CardContent className="space-y-5">
                                                {/* Overall Progress */}
                                                <div>
                                                    <div className="flex items-center justify-between mb-1.5">
                                                        <span className="text-sm text-gray-600 font-medium">Overall Progress</span>
                                                        <span className="text-sm font-bold text-gray-900">{ps.projectProgress || 0}%</span>
                                                    </div>
                                                    <div className="w-full h-3 bg-gray-100 rounded-full overflow-hidden">
                                                        <div
                                                            className="h-full bg-gradient-to-r from-blue-500 to-green-500 rounded-full transition-all duration-500"
                                                            style={{ width: `${ps.projectProgress || 0}%` }}
                                                        />
                                                    </div>
                                                </div>

                                                {/* Phase breakdown */}
                                                {ps.phases?.length > 0 && (
                                                    <div className="space-y-3">
                                                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Phases</p>
                                                        {ps.phases
                                                            .sort((a: any, b: any) => a.order - b.order)
                                                            .map((phase: any, idx: number) => (
                                                                <div key={idx} className="flex items-center gap-3">
                                                                    <div className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                                                                        phase.status === "completed" ? "bg-green-500 text-white" :
                                                                        phase.status === "in_progress" ? "bg-blue-500 text-white" :
                                                                        "bg-gray-200 text-gray-500"
                                                                    }`}>
                                                                        {phase.status === "completed" ? <CheckCircle className="h-4 w-4" /> : idx + 1}
                                                                    </div>
                                                                    <div className="flex-1 min-w-0">
                                                                        <div className="flex items-center justify-between">
                                                                            <span className={`text-sm font-medium ${phase.status === "completed" ? "text-gray-400 line-through" : "text-gray-900"}`}>
                                                                                {phase.name}
                                                                            </span>
                                                                            <span className="text-xs text-gray-500 ml-2">{phase.progressPercentage || 0}%</span>
                                                                        </div>
                                                                        <div className="w-full h-1.5 bg-gray-200 rounded-full overflow-hidden mt-1.5">
                                                                            <div
                                                                                className={`h-full rounded-full transition-all ${phase.status === "completed" ? "bg-green-500" : "bg-blue-500"}`}
                                                                                style={{ width: `${phase.progressPercentage || 0}%` }}
                                                                            />
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            ))
                                                        }
                                                    </div>
                                                )}
                                            </CardContent>
                                        </Card>
                                    );
                                })
                            )}

                            {/* ── Site Photos — day by day ── */}
                            {(() => {
                                if (siteUpdatesLoading) return (
                                    <Card key="site-loading">
                                        <CardContent className="py-10 text-center text-gray-400">
                                            <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />Loading site photos...
                                        </CardContent>
                                    </Card>
                                );

                                if (siteUpdates.length === 0) return (
                                    <Card key="site-empty">
                                        <CardContent className="py-10 text-center">
                                            <Camera className="h-10 w-10 text-gray-300 mx-auto mb-3" />
                                            <p className="text-sm font-medium text-gray-600">No site photos yet</p>
                                            <p className="text-xs text-gray-400 mt-1">Your supervisor will upload site progress photos here.</p>
                                        </CardContent>
                                    </Card>
                                );

                                // Group by date (day)
                                const grouped: Record<string, typeof siteUpdates> = {};
                                for (const u of siteUpdates) {
                                    const day = new Date(u.created_at).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
                                    if (!grouped[day]) grouped[day] = [];
                                    grouped[day].push(u);
                                }

                                return (
                                    <Card key="site-photos">
                                        <CardHeader>
                                            <CardTitle className="flex items-center gap-2 text-base">
                                                <Camera className="h-5 w-5 text-orange-500" />Site Photos
                                            </CardTitle>
                                            <CardDescription>Daily progress photos from your site supervisor.</CardDescription>
                                        </CardHeader>
                                        <CardContent className="space-y-8">
                                            {Object.entries(grouped).map(([day, updates]) => (
                                                <div key={day}>
                                                    {/* Day header */}
                                                    <div className="flex items-center gap-3 mb-4">
                                                        <div className="flex items-center gap-1.5 bg-orange-50 border border-orange-200 rounded-full px-3 py-1">
                                                            <MapPin className="h-3.5 w-3.5 text-orange-500" />
                                                            <span className="text-sm font-semibold text-orange-700">{day}</span>
                                                        </div>
                                                        <div className="flex-1 h-px bg-gray-100" />
                                                        <span className="text-xs text-gray-400">{updates.length} update{updates.length !== 1 ? "s" : ""}</span>
                                                    </div>

                                                    <div className="space-y-5">
                                                        {updates.map(u => {
                                                            const photos: string[] = u.metadata?.photo_urls ?? [];
                                                            const note: string = u.metadata?.note ?? "";
                                                            const time = new Date(u.created_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
                                                            return (
                                                                <div key={u.id} className="border border-gray-100 rounded-xl overflow-hidden">
                                                                    {/* Update header */}
                                                                    <div className="flex items-center justify-between px-4 py-2.5 bg-gray-50 border-b border-gray-100">
                                                                        <div className="flex items-center gap-2">
                                                                            <div className="h-6 w-6 rounded-full bg-orange-100 flex items-center justify-center text-orange-700 font-bold text-xs">
                                                                                {(u.performed_by_name || "S").charAt(0).toUpperCase()}
                                                                            </div>
                                                                            <span className="text-sm font-medium text-gray-700">{u.performed_by_name || "Supervisor"}</span>
                                                                        </div>
                                                                        <span className="text-xs text-gray-400">{time}</span>
                                                                    </div>

                                                                    {/* Note */}
                                                                    {note && (
                                                                        <div className="px-4 py-3 border-b border-gray-100">
                                                                            <p className="text-sm text-gray-700">{note}</p>
                                                                        </div>
                                                                    )}

                                                                    {/* Photos grid */}
                                                                    {photos.length > 0 && (
                                                                        <div className={`grid gap-1.5 p-3 ${photos.length === 1 ? "grid-cols-1" : photos.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
                                                                            {photos.map((url, i) => (
                                                                                <a key={i} href={url} target="_blank" rel="noopener noreferrer" className="block aspect-square rounded-lg overflow-hidden bg-gray-100 hover:opacity-90 transition-opacity">
                                                                                    <img src={url} alt={`Site photo ${i + 1}`} className="w-full h-full object-cover" />
                                                                                </a>
                                                                            ))}
                                                                        </div>
                                                                    )}

                                                                    {photos.length === 0 && !note && (
                                                                        <div className="px-4 py-3 text-sm text-gray-400 italic">No content in this update.</div>
                                                                    )}
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            ))}
                                        </CardContent>
                                    </Card>
                                );
                            })()}
                        </>
                    )}

                    {/* ── DESIGNS & FILES TAB ── */}
                    {activeTab === "files" && (
                        <Card>
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <FolderOpen className="h-5 w-5 text-violet-600" />Designs & Files
                                </CardTitle>
                                <CardDescription>Design files and drawings uploaded by your designer.</CardDescription>
                            </CardHeader>
                            <CardContent>
                                {filesLoading ? (
                                    <div className="text-center py-12 text-gray-400">
                                        <Loader2 className="h-8 w-8 animate-spin mx-auto mb-3" />Loading files...
                                    </div>
                                ) : designFiles.length === 0 ? (
                                    <div className="text-center py-12">
                                        <FolderOpen className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                                        <h3 className="text-base font-medium text-gray-900">No files yet</h3>
                                        <p className="text-sm text-gray-500 mt-1">Your designer hasn&apos;t uploaded any files yet.</p>
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        {Array.from(new Set(designFiles.map(f => f.phase))).map(phase => (
                                            <div key={phase}>
                                                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">{phase}</p>
                                                <div className="grid gap-2 sm:grid-cols-2">
                                                    {designFiles.filter(f => f.phase === phase).map(file => {
                                                        const isImage = /\.(png|jpg|jpeg|gif|webp|svg)$/i.test(file.name);
                                                        return (
                                                            <a key={file.id} href={file.url} target="_blank" rel="noopener noreferrer"
                                                                className="flex items-center gap-2 p-2.5 rounded-lg border border-violet-100 bg-violet-50 hover:bg-violet-100 transition-colors group"
                                                            >
                                                                {isImage ? <ImageIcon className="h-4 w-4 text-violet-500 shrink-0" /> : <FileText className="h-4 w-4 text-violet-500 shrink-0" />}
                                                                <div className="min-w-0 flex-1">
                                                                    <p className="text-sm font-medium text-gray-900 truncate group-hover:text-violet-700">{file.name}</p>
                                                                    {file.task && <p className="text-xs text-gray-500 truncate">{file.task}</p>}
                                                                    {file.uploadedAt && (
                                                                        <p className="text-xs text-gray-400">
                                                                            {new Date(file.uploadedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                                                                        </p>
                                                                    )}
                                                                </div>
                                                                <Download className="h-3.5 w-3.5 text-gray-400 group-hover:text-violet-600 shrink-0" />
                                                            </a>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    )}

                    {/* ── PAYMENTS TAB ── */}
                    {activeTab === "payments" && (
                        <>
                            {invoices.length === 0 ? (
                                <Card>
                                    <CardContent className="text-center py-16">
                                        <Wallet className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                                        <h3 className="text-base font-medium text-gray-900">No invoices yet</h3>
                                        <p className="text-sm text-gray-500 mt-1">Your payment invoices will appear here.</p>
                                    </CardContent>
                                </Card>
                            ) : (
                                <>
                                    {/* Summary */}
                                    <div className="grid grid-cols-3 gap-4">
                                        <Card className="border-none shadow-sm">
                                            <CardContent className="pt-5 pb-4 text-center">
                                                <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">Total Invoiced</p>
                                                <p className="text-xl font-bold text-gray-900">{formatAmount(paymentSummary.totalInvoiced)}</p>
                                            </CardContent>
                                        </Card>
                                        <Card className="border-none shadow-sm bg-green-50">
                                            <CardContent className="pt-5 pb-4 text-center">
                                                <p className="text-xs text-green-600 uppercase tracking-wider mb-1">Paid</p>
                                                <p className="text-xl font-bold text-green-700">{formatAmount(paymentSummary.totalPaid)}</p>
                                            </CardContent>
                                        </Card>
                                        <Card className={`border-none shadow-sm ${paymentSummary.outstanding > 0 ? "bg-red-50" : ""}`}>
                                            <CardContent className="pt-5 pb-4 text-center">
                                                <p className={`text-xs uppercase tracking-wider mb-1 ${paymentSummary.outstanding > 0 ? "text-red-500" : "text-gray-500"}`}>Outstanding</p>
                                                <p className={`text-xl font-bold ${paymentSummary.outstanding > 0 ? "text-red-700" : "text-gray-900"}`}>{formatAmount(paymentSummary.outstanding)}</p>
                                            </CardContent>
                                        </Card>
                                    </div>

                                    {/* Invoice list */}
                                    <Card>
                                        <CardHeader>
                                            <CardTitle className="flex items-center gap-2 text-base">
                                                <CreditCard className="h-5 w-5 text-emerald-600" />Invoices
                                            </CardTitle>
                                        </CardHeader>
                                        <CardContent>
                                            <div className="space-y-3">
                                                {invoices.map(inv => {
                                                    const outstanding = inv.amount - inv.paidAmount;
                                                    const isPaid = outstanding <= 0;
                                                    const dueDate = inv.dueDate?.toDate ? inv.dueDate.toDate() : new Date(inv.dueDate);
                                                    const isOverdue = !isPaid && dueDate.getTime() < Date.now();
                                                    return (
                                                        <div key={inv.id} className="flex items-center justify-between p-3 border rounded-xl">
                                                            <div className="space-y-0.5">
                                                                <div className="flex items-center gap-2">
                                                                    <span className="font-mono text-sm font-semibold text-gray-900">{inv.invoiceNumber}</span>
                                                                    <Badge variant="outline" className={
                                                                        isPaid ? "bg-green-100 text-green-800 border-green-200" :
                                                                        isOverdue ? "bg-red-100 text-red-800 border-red-200" :
                                                                        "bg-amber-100 text-amber-800 border-amber-200"
                                                                    }>
                                                                        {isPaid ? "Paid" : isOverdue ? "Overdue" : "Due"}
                                                                    </Badge>
                                                                </div>
                                                                <p className="text-xs text-gray-500">Due: {formatDate(inv.dueDate)}{inv.description && ` · ${inv.description}`}</p>
                                                            </div>
                                                            <div className="text-right">
                                                                <p className="font-bold text-gray-900">{formatAmount(inv.amount)}</p>
                                                                {!isPaid && <p className="text-xs text-red-600"><IndianRupee className="inline h-3 w-3" />{outstanding.toLocaleString("en-IN")} due</p>}
                                                                {isPaid && <p className="text-xs text-green-600">Fully paid</p>}
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </CardContent>
                                    </Card>
                                </>
                            )}
                        </>
                    )}
                </div>
            </div>

            {/* Track Order Dialog */}
            <Dialog open={isTrackingOpen} onOpenChange={setIsTrackingOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Order Tracking</DialogTitle>
                        <DialogDescription>Timeline for Order #{trackingOrder?.id?.slice(0, 8)}</DialogDescription>
                    </DialogHeader>
                    <div className="mt-4">
                        <div className="relative pl-4 border-l-2 border-gray-200 space-y-6">
                            <div className="relative">
                                <div className="absolute -left-[21px] top-1 h-3 w-3 rounded-full bg-green-500 border-2 border-white" />
                                <p className="text-sm font-semibold text-gray-900">Order Received</p>
                                <p className="text-xs text-gray-500 mt-0.5">{formatDate(trackingOrder?.createdAt)}</p>
                            </div>
                            {trackingOrder?.status !== "pending" && (
                                <div className="relative">
                                    <div className="absolute -left-[21px] top-1 h-3 w-3 rounded-full bg-blue-500 border-2 border-white" />
                                    <p className="text-sm font-semibold text-gray-900 capitalize">{(trackingOrder?.status || "").replace(/_/g, " ")}</p>
                                </div>
                            )}
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}

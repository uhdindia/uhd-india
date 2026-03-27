"use client";

import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase";

export interface Order {
    id: string;
    customerName?: string;
    customerPhone?: string;
    customerEmail?: string;
    customerCity?: string;
    segment?: string;
    plan?: string;
    carpetArea?: number;
    lineItems?: any[];
    totalAmount?: number;
    status?: "draft" | "sent" | "approved" | "rejected" | "expired";
    createdAt?: any;
    tenantId: string;
    pdfUrl?: string;
    assignedTo?: string;
    leadId?: string;
    validUntil?: string;
    // Legacy compat aliases
    clientName?: string;
    clientPhone?: string;
    clientEmail?: string;
    estimatedAmount?: number;
    timeline?: Array<{ action: string; summary: string; timestamp: any; actorId?: string }>;
}

export interface OrderStats {
    draft: number;
    sent: number;
    approved: number;
    rejected: number;
    totalValue: number;
}

function mapRow(r: any, tenantId: string): Order {
    const ci = r.customer_info || {};
    const ps = r.project_summary || {};
    return {
        id: r.id,
        customerName: ci.name ?? undefined,
        customerPhone: ci.phone ?? undefined,
        customerEmail: ci.email ?? undefined,
        customerCity: ci.city ?? undefined,
        segment: ps.segment ?? r.segment ?? undefined,
        plan: ps.plan ?? r.plan ?? undefined,
        carpetArea: ps.carpetArea ?? undefined,
        lineItems: r.line_items ?? [],
        totalAmount: r.total_amount ?? undefined,
        status: r.status || "draft",
        createdAt: r.created_at ?? undefined,
        tenantId,
        pdfUrl: r.pdf_url ?? undefined,
        assignedTo: r.assigned_to ?? undefined,
        leadId: r.lead_id ?? undefined,
        validUntil: r.valid_until ?? undefined,
        clientName: ci.name ?? undefined,
        clientPhone: ci.phone ?? undefined,
        clientEmail: ci.email ?? undefined,
        estimatedAmount: r.total_amount ?? undefined,
        timeline: [],
    };
}

export function useOrders(tenantId: string | null, storeId?: string | null) {
    const queryClient = useQueryClient();
    const qk = ["orders", tenantId, storeId] as const;

    const { data: orders = [], isLoading: loading } = useQuery({
        queryKey: qk,
        queryFn: async () => {
            const { data } = await getSupabase()
                .from("estimates")
                .select("id,customer_info,project_summary,total_amount,status,created_at,pdf_url,assigned_to,lead_id")
                .eq("tenant_id", tenantId!)
                .order("created_at", { ascending: false })
                .limit(200);
            return (data || []).map((r) => mapRow(r, tenantId!));
        },
        enabled: !!tenantId,
    });

    const invalidate = useCallback(
        () => queryClient.invalidateQueries({ queryKey: qk }),
        [queryClient, qk]
    );

    const stats: OrderStats = useMemo(() => {
        const draft = orders.filter((o) => o.status === "draft").length;
        const sent = orders.filter((o) => o.status === "sent").length;
        const approved = orders.filter((o) => o.status === "approved").length;
        const rejected = orders.filter((o) => o.status === "rejected").length;
        const totalValue = orders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
        return { draft, sent, approved, rejected, totalValue };
    }, [orders]);

    const updateOrderStatus = useCallback(
        async (orderId: string, status: "draft" | "sent" | "approved" | "rejected") => {
            if (!tenantId) return false;
            try {
                const { error } = await getSupabase()
                    .from("estimates")
                    .update({ status })
                    .eq("id", orderId)
                    .eq("tenant_id", tenantId);
                if (error) throw error;
                invalidate();
                return true;
            } catch (error) {
                console.error("Error updating order status:", error);
                return false;
            }
        },
        [tenantId, invalidate]
    );

    const updateOrderDetails = useCallback(
        async (orderId: string, updates: Partial<Order>) => {
            if (!tenantId) return false;
            try {
                const dbUpdates: Record<string, any> = {};
                if (updates.assignedTo !== undefined) dbUpdates.assigned_to = updates.assignedTo;
                if (updates.status !== undefined) dbUpdates.status = updates.status;
                if (updates.pdfUrl !== undefined) dbUpdates.pdf_url = updates.pdfUrl;
                if (updates.totalAmount !== undefined) dbUpdates.total_amount = updates.totalAmount;
                const { error } = await getSupabase()
                    .from("estimates")
                    .update(dbUpdates)
                    .eq("id", orderId)
                    .eq("tenant_id", tenantId);
                if (error) throw error;
                invalidate();
                return true;
            } catch (error) {
                console.error("Error updating order details:", error);
                return false;
            }
        },
        [tenantId, invalidate]
    );

    return { orders, stats, loading, updateOrderStatus, updateOrderDetails };
}

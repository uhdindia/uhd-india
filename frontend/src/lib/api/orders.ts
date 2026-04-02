"use client";

import { apiFetch } from "./_auth";
import type { Order } from "@/hooks/useOrders";

export const ordersApi = {
  list: (tenantId: string) =>
    apiFetch<Order[]>(`/api/orders?tenantId=${tenantId}`),

  updateStatus: (id: string, status: string) =>
    apiFetch<{ success: boolean }>(`/api/orders/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),

  update: (id: string, data: Partial<Order>) =>
    apiFetch<{ success: boolean }>(`/api/orders/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
};

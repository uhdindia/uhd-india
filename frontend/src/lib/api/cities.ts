"use client";

import { apiFetch } from "./_auth";
import type { City } from "@/hooks/useCities";

export const citiesApi = {
  list: (tenantId: string) =>
    apiFetch<City[]>(`/api/cities?tenantId=${tenantId}`),

  create: (tenantId: string, name: string) =>
    apiFetch<{ id: string }>("/api/cities", {
      method: "POST",
      body: JSON.stringify({ tenantId, name }),
    }),

  update: (id: string, data: Partial<City>) =>
    apiFetch<{ success: boolean }>(`/api/cities/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  delete: (id: string) =>
    apiFetch<{ success: boolean }>(`/api/cities/${id}`, { method: "DELETE" }),
};

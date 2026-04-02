"use client";

import { apiFetch } from "./_auth";
import type { Vendor, VendorInput } from "@/hooks/useVendors";

export const vendorsApi = {
  list: () => apiFetch<Vendor[]>("/api/vendors"),

  create: (data: VendorInput) =>
    apiFetch<{ id: string }>("/api/vendors", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  update: (id: string, data: Partial<VendorInput>) =>
    apiFetch<{ success: boolean }>(`/api/vendors/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  delete: (id: string) =>
    apiFetch<{ success: boolean }>(`/api/vendors/${id}`, { method: "DELETE" }),
};

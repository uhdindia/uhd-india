"use client";

import { apiFetch } from "./_auth";
import type { Lead } from "@/hooks/useLeads";

export type CreateLeadInput = Omit<Lead, "id" | "createdAt" | "updatedAt" | "temperature" | "timeline" | "tenantId">;

export const leadsApi = {
  create: (data: CreateLeadInput) =>
    apiFetch<{ id: string }>("/api/leads", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  update: (id: string, data: Partial<Lead>) =>
    apiFetch<{ success: boolean }>(`/api/leads/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  changeStage: (id: string, stage: string, note?: string) =>
    apiFetch<{ success: boolean }>(`/api/leads/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ stage, note }),
    }),

  assign: (id: string, userId: string) =>
    apiFetch<{ success: boolean }>(`/api/leads/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ assignedTo: userId }),
    }),

  delete: (id: string) =>
    apiFetch<{ success: boolean }>(`/api/leads/${id}`, { method: "DELETE" }),
};

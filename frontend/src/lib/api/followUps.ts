"use client";

import { apiFetch } from "./_auth";
import type { FollowUp } from "@/hooks/useFollowUps";

export const followUpsApi = {
  list: () => apiFetch<FollowUp[]>("/api/follow-ups"),

  create: (data: Omit<FollowUp, "id">) =>
    apiFetch<{ id: string }>("/api/follow-ups", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  update: (id: string, data: Partial<FollowUp>) =>
    apiFetch<{ success: boolean }>(`/api/follow-ups/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  complete: (id: string, outcome: string) =>
    apiFetch<{ success: boolean }>(`/api/follow-ups/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "completed", outcome }),
    }),

  reschedule: (id: string, scheduledAt: string) =>
    apiFetch<{ success: boolean }>(`/api/follow-ups/${id}/reschedule`, {
      method: "POST",
      body: JSON.stringify({ scheduledAt }),
    }),

  delete: (id: string) =>
    apiFetch<{ success: boolean }>(`/api/follow-ups/${id}`, { method: "DELETE" }),
};

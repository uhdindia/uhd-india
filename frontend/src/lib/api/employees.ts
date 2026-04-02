"use client";

import { apiFetch } from "./_auth";
import type { TeamMember } from "@/hooks/useTeam";

export const employeesApi = {
  update: (id: string, data: Partial<TeamMember>) =>
    apiFetch<{ success: boolean }>(`/api/employees/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  deactivate: (id: string) =>
    apiFetch<{ success: boolean }>(`/api/employees/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ isActive: false }),
    }),
};

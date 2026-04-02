"use client";

import { apiFetch } from "./_auth";
import type { ConsultationRequest } from "@/hooks/useConsultations";

export const consultationsApi = {
  list: () => apiFetch<ConsultationRequest[]>("/api/consultations"),

  update: (id: string, data: Partial<ConsultationRequest>) =>
    apiFetch<{ success: boolean }>(`/api/consultations/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  convertToLead: (id: string) =>
    apiFetch<{ leadId: string }>(`/api/consultations/${id}/convert`, {
      method: "POST",
    }),
};

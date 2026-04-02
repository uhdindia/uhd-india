"use client";

import { apiFetch } from "./_auth";
import type { PortfolioItem } from "@/hooks/usePortfolio";

export const portfolioApi = {
  list: () => apiFetch<PortfolioItem[]>("/api/portfolio"),

  create: (data: Omit<PortfolioItem, "id" | "createdAt">) =>
    apiFetch<{ id: string }>("/api/portfolio", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  update: (id: string, data: Partial<PortfolioItem>) =>
    apiFetch<{ success: boolean }>(`/api/portfolio/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  delete: (id: string) =>
    apiFetch<{ success: boolean }>(`/api/portfolio/${id}`, { method: "DELETE" }),
};

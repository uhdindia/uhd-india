"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase";
import {
  createContract as svcCreate,
  updateContract as svcUpdate,
  deleteContract as svcDelete,
  sendForSigning as svcSendForSigning,
  computeContractStats,
  fetchActivityLog as svcFetchActivityLog,
  updateClauses as svcUpdateClauses,
  activateContract as svcActivate,
  terminateContract as svcTerminate,
  renewContract as svcRenew,
  saveTemplate as svcSaveTemplate,
} from "@/lib/services/contractService";
import type {
  Contract,
  ContractClause,
  ContractStats,
  ContractActivityLog,
  ContractTemplate,
  ContractType,
} from "@/types/contracts";

// ---------------------------------------------------------------------------
// Row → Contract mapper
// ---------------------------------------------------------------------------

function mapRow(row: any): Contract {
  let clauses: ContractClause[] = [];
  let extras: Record<string, any> = {};
  try {
    const parsed = JSON.parse(row.content || "[]");
    if (Array.isArray(parsed)) {
      clauses = parsed;
    } else if (parsed && typeof parsed === "object") {
      clauses = parsed.clauses || [];
      extras = parsed;
    }
  } catch { /* ignore */ }

  return {
    id: row.id,
    tenantId: row.tenant_id ?? "",
    contractNumber: row.contract_number ?? `CNT-${row.id?.slice(0, 8)}`,
    type: row.type ?? extras.type ?? "client",
    title: row.title ?? "",
    status: row.status ?? "draft",
    partyA: extras.partyA ?? { name: "", email: "" },
    partyB: extras.partyB ?? { name: "", email: "" },
    startDate: extras.startDate ?? row.start_date ?? undefined,
    endDate: extras.endDate ?? row.end_date ?? undefined,
    clauses,
    customFields: extras.customFields ?? { totalValue: row.amount ?? 0, paymentSchedule: [] },
    signToken: row.sign_token ?? undefined,
    signTokenExpiry: row.sign_token_expiry ?? undefined,
    sentAt: row.sent_at ?? undefined,
    viewedAt: row.viewed_at ?? extras.viewedAt ?? undefined,
    signedByPartyB: !!row.signed_at,
    partyBSignedAt: row.signed_at ?? undefined,
    pdfUrl: row.pdf_url ?? extras.pdfUrl ?? undefined,
    notes: extras.notes ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  } as Contract;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useContracts(tenantId: string | null) {
  const queryClient = useQueryClient();
  const qk = ["contracts", tenantId] as const;
  const tqk = ["contractTemplates", tenantId] as const;

  // ── Contracts query ──────────────────────────────────────────────────────

  const { data: contracts = [], isLoading: loading } = useQuery({
    queryKey: qk,
    queryFn: async (): Promise<Contract[]> => {
      const { data, error } = await getSupabase()
        .from("contracts")
        .select("*")
        .eq("tenant_id", tenantId!)
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []).map(mapRow);
    },
    enabled: !!tenantId,
    staleTime: 30_000,
  });

  // ── Templates query (no-op, stored locally only) ─────────────────────────

  const { data: templates = [] } = useQuery<ContractTemplate[]>({
    queryKey: tqk,
    queryFn: async () => [],
    enabled: !!tenantId,
    staleTime: Infinity,
  });

  // ── Stats ────────────────────────────────────────────────────────────────

  const stats = useMemo<ContractStats>(
    () => computeContractStats(contracts),
    [contracts]
  );

  // ── Invalidation ─────────────────────────────────────────────────────────

  const invalidate = useCallback(
    () => queryClient.invalidateQueries({ queryKey: qk }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [queryClient]
  );

  // ── Mutations ────────────────────────────────────────────────────────────

  const createContract = useCallback(
    async (data: Omit<Contract, "id" | "createdAt" | "updatedAt">) => {
      if (!tenantId) return null;
      try {
        const id = await svcCreate(tenantId, data);
        invalidate();
        return id;
      } catch (err) {
        console.error("Error creating contract:", err);
        return null;
      }
    },
    [tenantId, invalidate]
  );

  const updateContract = useCallback(
    async (
      contractId: string,
      updates: Partial<Omit<Contract, "id" | "tenantId" | "createdAt">>
    ) => {
      if (!tenantId) return;
      try {
        await svcUpdate(tenantId, contractId, updates);
        invalidate();
      } catch (err) {
        console.error("Error updating contract:", err);
      }
    },
    [tenantId, invalidate]
  );

  const deleteContract = useCallback(
    async (contractId: string) => {
      if (!tenantId) return;
      try {
        await svcDelete(tenantId, contractId);
        invalidate();
      } catch (err) {
        console.error("Error deleting contract:", err);
      }
    },
    [tenantId, invalidate]
  );

  const sendForSigning = useCallback(
    async (contractId: string): Promise<string | null> => {
      if (!tenantId) return null;
      try {
        const token = await svcSendForSigning(tenantId, contractId);
        invalidate();
        return token;
      } catch (err) {
        console.error("Error sending for signing:", err);
        return null;
      }
    },
    [tenantId, invalidate]
  );

  const fetchActivityLog = useCallback(
    async (contractId: string): Promise<ContractActivityLog[]> => {
      if (!tenantId) return [];
      return svcFetchActivityLog(tenantId, contractId);
    },
    [tenantId]
  );

  const updateClauses = useCallback(
    async (contractId: string, clauses: ContractClause[]) => {
      if (!tenantId) return;
      try {
        await svcUpdateClauses(tenantId, contractId, clauses);
        invalidate();
      } catch (err) {
        console.error("Error updating clauses:", err);
      }
    },
    [tenantId, invalidate]
  );

  const activateContract = useCallback(
    async (contractId: string) => {
      if (!tenantId) return;
      try {
        await svcActivate(tenantId, contractId);
        invalidate();
      } catch (err) {
        console.error("Error activating contract:", err);
      }
    },
    [tenantId, invalidate]
  );

  const terminateContract = useCallback(
    async (contractId: string, reason: string) => {
      if (!tenantId) return;
      try {
        await svcTerminate(tenantId, contractId, reason);
        invalidate();
      } catch (err) {
        console.error("Error terminating contract:", err);
      }
    },
    [tenantId, invalidate]
  );

  const renewContract = useCallback(
    async (contractId: string, newEndDate: string) => {
      if (!tenantId) return;
      try {
        await svcRenew(tenantId, contractId, newEndDate);
        invalidate();
      } catch (err) {
        console.error("Error renewing contract:", err);
      }
    },
    [tenantId, invalidate]
  );

  const saveTemplate = useCallback(
    async (type: ContractType, clauses: ContractClause[]) => {
      if (!tenantId) return;
      try {
        await svcSaveTemplate(tenantId, type, clauses);
        queryClient.invalidateQueries({ queryKey: tqk });
      } catch (err) {
        console.error("Error saving template:", err);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tenantId, queryClient]
  );

  // ── Auto-expiry checker ───────────────────────────────────────────────────

  const ranRef = useRef(false);
  useEffect(() => {
    if (!tenantId || contracts.length === 0 || ranRef.current) return;
    ranRef.current = true;
    const now = new Date();
    const supabase = getSupabase();
    contracts
      .filter((c) => c.status === "active" && c.endDate && new Date(c.endDate) < now)
      .forEach((c) => {
        void supabase
          .from("contracts")
          .update({ status: "expired", updated_at: new Date().toISOString() })
          .eq("id", c.id);
      });
  }, [contracts, tenantId]);

  return {
    contracts,
    stats,
    loading,
    templates,
    createContract,
    updateContract,
    deleteContract,
    sendForSigning,
    fetchActivityLog,
    updateClauses,
    activateContract,
    terminateContract,
    renewContract,
    saveTemplate,
  };
}

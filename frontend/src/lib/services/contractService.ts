import { getSupabaseAdmin } from "@/lib/supabase";
import type {
  Contract,
  ContractActivityLog,
  ContractClause,
  ContractStats,
  ContractTemplate,
  ContractType,
} from "@/types/contracts";

export type { ContractType };

// Sign Token — 32-char hex, 7-day expiry
export function generateSignToken(): { token: string; expiry: Date } {
  const array = new Uint8Array(16);
  if (typeof window !== "undefined" && window.crypto) {
    window.crypto.getRandomValues(array);
  } else {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const crypto = require("crypto");
    const buf = crypto.randomBytes(16);
    for (let i = 0; i < 16; i++) array[i] = buf[i];
  }
  const token = Array.from(array)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const expiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  return { token, expiry };
}

export function computeContractStats(contracts: Contract[]): ContractStats {
  const now = Date.now();
  const thirtyDays = 30 * 24 * 60 * 60 * 1000;
  let totalValue = 0;
  let expiring = 0;
  for (const c of contracts) {
    const cf = c.customFields as any;
    if (cf?.totalValue) totalValue += cf.totalValue;
    else if (cf?.salary) totalValue += cf.salary;
    if (c.endDate && c.status === "active") {
      const endMs = new Date(c.endDate).getTime();
      if (endMs > now && endMs - now <= thirtyDays) expiring++;
    }
  }
  return {
    total: contracts.length,
    draft: contracts.filter((c) => c.status === "draft").length,
    active: contracts.filter((c) => c.status === "active").length,
    awaitingSignature: contracts.filter((c) => c.status === "sent" || c.status === "viewed").length,
    expiring,
    expired: contracts.filter((c) => c.status === "expired").length,
    terminated: contracts.filter((c) => c.status === "terminated").length,
    totalValue,
  };
}

export async function createContract(
  tenantId: string,
  data: Omit<Contract, "id" | "createdAt" | "updatedAt">
): Promise<string> {
  const supabase = getSupabaseAdmin();
  const now = new Date().toISOString();
  const { data: row, error } = await supabase
    .from("contracts")
    .insert({
      lead_id: (data as any).leadId || null,
      customer_id: (data as any).customerId || (data as any).clientId || null,
      title: data.title || data.type || "Contract",
      status: data.status || "draft",
      amount: (data as any).amount || 0,
      content: data.clauses ? JSON.stringify(data.clauses) : null,
      created_at: now,
      updated_at: now,
    })
    .select("id")
    .single();
  if (error) throw error;
  return row.id;
}

export async function updateContract(
  tenantId: string,
  contractId: string,
  updates: Partial<Omit<Contract, "id" | "tenantId" | "createdAt">>
): Promise<void> {
  const supabase = getSupabaseAdmin();
  const dbUpdates: Record<string, any> = { updated_at: new Date().toISOString() };
  if (updates.status !== undefined) dbUpdates.status = updates.status;
  if ((updates as any).title !== undefined) dbUpdates.title = (updates as any).title;
  if ((updates as any).amount !== undefined) dbUpdates.amount = (updates as any).amount;
  if ((updates as any).signedAt !== undefined) dbUpdates.signed_at = (updates as any).signedAt;
  if (updates.clauses !== undefined) dbUpdates.content = JSON.stringify(updates.clauses);
  if (updates.endDate !== undefined) {
    const { data: existing } = await supabase
      .from("contracts")
      .select("content")
      .eq("id", contractId)
      .single();
    let parsed: any = {};
    try { parsed = existing?.content ? JSON.parse(existing.content) : {}; } catch { parsed = {}; }
    if (Array.isArray(parsed)) parsed = { clauses: parsed };
    parsed.endDate = updates.endDate;
    dbUpdates.content = JSON.stringify(parsed);
  }
  const knownMapped = new Set(["status", "clauses", "endDate"]);
  for (const [key, val] of Object.entries(updates)) {
    if (!knownMapped.has(key) && val !== undefined) {
      const snakeKey = key.replace(/([A-Z])/g, "_$1").toLowerCase();
      dbUpdates[snakeKey] = val;
    }
  }
  const { error } = await supabase.from("contracts").update(dbUpdates).eq("id", contractId);
  if (error) throw error;
}

export async function deleteContract(tenantId: string, contractId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from("contracts").delete().eq("id", contractId);
  if (error) throw error;
}

export async function sendForSigning(tenantId: string, contractId: string): Promise<string> {
  const { token, expiry } = generateSignToken();
  await updateContract(tenantId, contractId, {
    status: "sent",
    signToken: token,
    signTokenExpiry: expiry.toISOString(),
    sentAt: new Date().toISOString(),
  } as any);
  return token;
}

export async function fetchActivityLog(
  tenantId: string,
  contractId: string
): Promise<ContractActivityLog[]> {
  return [];
}

export async function updateClauses(
  tenantId: string,
  contractId: string,
  clauses: ContractClause[]
): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from("contracts")
    .update({ content: JSON.stringify(clauses), updated_at: new Date().toISOString() })
    .eq("id", contractId);
  if (error) throw error;
}

export async function activateContract(tenantId: string, contractId: string): Promise<void> {
  await updateContract(tenantId, contractId, { status: "active" });
}

export async function terminateContract(
  tenantId: string,
  contractId: string,
  reason: string
): Promise<void> {
  await updateContract(tenantId, contractId, { status: "terminated" });
}

export async function renewContract(
  tenantId: string,
  contractId: string,
  newEndDate: string
): Promise<void> {
  await updateContract(tenantId, contractId, { status: "renewed", endDate: newEndDate });
}

export async function getContractByToken(
  token: string
): Promise<{ contract: Contract; tenantId: string } | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("contracts")
    .select("*")
    .eq("sign_token", token)
    .single();
  if (error || !data) return null;
  let clauses: ContractClause[] = [];
  try {
    const parsed = JSON.parse(data.content || "[]");
    clauses = Array.isArray(parsed) ? parsed : parsed.clauses || [];
  } catch { clauses = []; }
  const contract: Contract = {
    id: data.id,
    tenantId: "",
    type: data.type || "service",
    status: data.status,
    title: data.title,
    clauses,
    signToken: data.sign_token,
    signTokenExpiry: data.sign_token_expiry,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
  } as Contract;
  return { contract, tenantId: "" };
}

export async function recordSignature(
  tenantId: string,
  contractId: string,
  signatureDataUrl: string,
  ip: string
): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from("contracts")
    .update({
      signed_at: new Date().toISOString(),
      status: "signed",
      updated_at: new Date().toISOString(),
    })
    .eq("id", contractId);
  if (error) throw error;
}

// Templates not yet stored in Supabase schema — no-op.
export async function saveTemplate(
  tenantId: string,
  type: ContractType,
  clauses: ContractClause[]
): Promise<void> {}

// Activity logging — no-op until activity_logs table is added.
export function logActivity(
  tenantId: string,
  contractId: string,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  actionOrDetails: string | { action: string; summary?: string; actorId?: string },
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  details?: any
): void {}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function generateContractNumber(_tenantId?: string): string {
  const ts = Date.now().toString(36).toUpperCase();
  return `CNT-${ts}`;
}

// PDF upload — uploads to Supabase Storage and returns public URL.
export async function uploadContractPdf(tenantIdOrContractId: string, contractIdOrBlob: string | Blob, blobArg?: Blob): Promise<string> {
  // Support both (contractId, blob) and (tenantId, contractId, blob) call signatures
  let contractId: string;
  let pdfBlob: Blob;
  if (blobArg !== undefined) {
    contractId = contractIdOrBlob as string;
    pdfBlob = blobArg;
  } else {
    contractId = tenantIdOrContractId;
    pdfBlob = contractIdOrBlob as Blob;
  }

  const { getSupabaseAdmin } = await import("@/lib/supabase");
  const supabase = getSupabaseAdmin();
  const path = `contracts/${contractId}/contract.pdf`;
  const { error } = await supabase.storage.from("documents").upload(path, pdfBlob, {
    contentType: "application/pdf",
    upsert: true,
  });
  if (error) throw error;
  const { data } = supabase.storage.from("documents").getPublicUrl(path);
  return data.publicUrl;
}

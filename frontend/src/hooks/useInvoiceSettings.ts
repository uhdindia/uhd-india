"use client";

import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase/client";

export interface InvoiceCompanySettings {
  companyName: string;
  companyTagline: string;
  companyAddress: string;
  companyCity: string;
  companyPhone: string;
  companyEmail: string;
  companyGstin: string;
  companyWebsite: string;
  logoUrl: string;
  // Default bank details (pre-fill in invoice form)
  defaultBankName: string;
  defaultAccountNo: string;
  defaultIfsc: string;
  defaultBranch: string;
  defaultUpi: string;
  // Default invoice notes/terms
  defaultNotes: string;
}

export const EMPTY_SETTINGS: InvoiceCompanySettings = {
  companyName: "UHD Design",
  companyTagline: "Interior Design Studio",
  companyAddress: "",
  companyCity: "Hyderabad, Telangana, India",
  companyPhone: "",
  companyEmail: "",
  companyGstin: "",
  companyWebsite: "",
  logoUrl: "",
  defaultBankName: "",
  defaultAccountNo: "",
  defaultIfsc: "",
  defaultBranch: "",
  defaultUpi: "",
  defaultNotes: "",
};

function mapRow(row: any): InvoiceCompanySettings {
  const d = row?.settings ?? {};
  return {
    companyName: d.company_name ?? "UHD Design",
    companyTagline: d.company_tagline ?? "Interior Design Studio",
    companyAddress: d.company_address ?? "",
    companyCity: d.company_city ?? "Hyderabad, Telangana, India",
    companyPhone: d.company_phone ?? "",
    companyEmail: d.company_email ?? "",
    companyGstin: d.company_gstin ?? "",
    companyWebsite: d.company_website ?? "",
    logoUrl: d.logo_url ?? "",
    defaultBankName: d.default_bank_name ?? "",
    defaultAccountNo: d.default_account_no ?? "",
    defaultIfsc: d.default_ifsc ?? "",
    defaultBranch: d.default_branch ?? "",
    defaultUpi: d.default_upi ?? "",
    defaultNotes: d.default_notes ?? "",
  };
}

export function useInvoiceSettings() {
  const queryClient = useQueryClient();

  const { data: settings = EMPTY_SETTINGS, isLoading } = useQuery({
    queryKey: ["invoice-settings"],
    queryFn: async () => {
      const supabase = getSupabase();
      const { data } = await supabase
        .from("invoice_settings")
        .select("*")
        .eq("id", "main")
        .maybeSingle();
      return data ? mapRow(data) : EMPTY_SETTINGS;
    },
    staleTime: 60000,
  });

  const save = useCallback(
    async (updated: InvoiceCompanySettings) => {
      const supabase = getSupabase();
      const payload = {
        company_name: updated.companyName,
        company_tagline: updated.companyTagline,
        company_address: updated.companyAddress,
        company_city: updated.companyCity,
        company_phone: updated.companyPhone,
        company_email: updated.companyEmail,
        company_gstin: updated.companyGstin,
        company_website: updated.companyWebsite,
        logo_url: updated.logoUrl,
        default_bank_name: updated.defaultBankName,
        default_account_no: updated.defaultAccountNo,
        default_ifsc: updated.defaultIfsc,
        default_branch: updated.defaultBranch,
        default_upi: updated.defaultUpi,
        default_notes: updated.defaultNotes,
      };
      const { error } = await supabase
        .from("invoice_settings")
        .upsert({ id: "main", settings: payload }, { onConflict: "id" });
      if (error) throw error;
      queryClient.invalidateQueries({ queryKey: ["invoice-settings"] });
    },
    [queryClient]
  );

  return { settings, isLoading, save };
}

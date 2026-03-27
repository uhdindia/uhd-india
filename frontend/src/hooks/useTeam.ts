"use client";

import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase";

export interface TeamMember {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  area: string;
  roles: string[];
  isOwner: boolean;
  isActive: boolean;
  joinedAt: string;
}

// Backward-compat alias
export type Employee = TeamMember;

function mapRowToTeamMember(row: any): TeamMember {
  return {
    id: row.id,
    userId: row.user_id ?? row.id,
    fullName: row.name ?? "",
    email: row.email ?? "",
    phone: row.phone ?? "",
    area: row.department ?? "",
    roles: row.role ? [row.role] : [],
    isOwner: row.role === "admin",
    isActive: row.status === "active",
    joinedAt: row.joined_at ?? row.created_at ?? "",
  };
}

export function useTeam(tenantId?: string | null) {
  const queryClient = useQueryClient();
  const qk = ["team"] as const;

  const { data: members = [], isLoading: loading } = useQuery<TeamMember[]>({
    queryKey: qk,
    queryFn: async () => {
      const supabase = getSupabase();
      const { data, error } = await supabase
        .from("employees")
        .select("*")
        .order("name");
      if (error) throw new Error(error.message);
      return (data ?? []).map(mapRowToTeamMember);
    },
  });

  const invalidate = useCallback(
    () => queryClient.invalidateQueries({ queryKey: qk }),
    [queryClient]
  );

  const addMember = useCallback(
    async (data: {
      email: string;
      fullName: string;
      phone?: string;
      area?: string;
      roles?: string[];
      password?: string;
    }) => {
      try {
        if (data.password) {
          const res = await fetch("/api/employee-register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              tenantId: tenantId ?? null,
              name: data.fullName,
              email: data.email,
              phone: data.phone,
              area: data.area,
              password: data.password,
              roles: data.roles,
            }),
          });
          const result = await res.json();
          if (res.ok) {
            invalidate();
            return result.tenantUserId ?? result.employeeId ?? null;
          }
          console.warn("API member creation fallback:", result.error);
        }

        const supabase = getSupabase();
        const { data: inserted, error } = await supabase
          .from("employees")
          .insert({
            name: data.fullName,
            email: data.email,
            phone: data.phone || "",
            department: data.area || "",
            role: data.roles?.[0] || "designer",
            status: "active",
            joined_at: new Date().toISOString(),
          })
          .select("id")
          .single();
        if (error) throw new Error(error.message);
        invalidate();
        return inserted?.id ?? null;
      } catch (error) {
        console.error("Error adding team member:", error);
        return null;
      }
    },
    [tenantId, invalidate]
  );

  const updateMember = useCallback(
    async (id: string, updates: Partial<TeamMember>) => {
      try {
        const dbUpdates: Record<string, any> = {};
        if (updates.fullName !== undefined) dbUpdates.name = updates.fullName;
        if (updates.phone !== undefined) dbUpdates.phone = updates.phone;
        if (updates.area !== undefined) dbUpdates.department = updates.area;
        if (updates.roles !== undefined && updates.roles.length > 0) dbUpdates.role = updates.roles[0];
        if (updates.isActive !== undefined) dbUpdates.status = updates.isActive ? "active" : "inactive";
        const supabase = getSupabase();
        const { error } = await supabase
          .from("employees")
          .update(dbUpdates)
          .eq("id", id);
        if (error) throw new Error(error.message);
        invalidate();
        return true;
      } catch (error) {
        console.error("Error updating team member:", error);
        return false;
      }
    },
    [invalidate]
  );

  const removeMember = useCallback(
    async (id: string) => {
      try {
        const supabase = getSupabase();
        const { error } = await supabase
          .from("employees")
          .update({ status: "inactive" })
          .eq("id", id);
        if (error) throw new Error(error.message);
        invalidate();
        return true;
      } catch (error) {
        console.error("Error removing team member:", error);
        return false;
      }
    },
    [invalidate]
  );

  const getMembersByRole = useCallback(
    (roleName: string) => members.filter((m) => m.roles.includes(roleName) && m.isActive),
    [members]
  );

  return {
    members,
    employees: members,
    loading,
    addMember,
    addEmployee: addMember,
    updateMember,
    updateEmployee: updateMember,
    removeMember,
    deleteEmployee: removeMember,
    getMembersByRole,
    getEmployeesByRole: getMembersByRole,
  };
}

// Backward-compat alias
export const useEmployees = useTeam;


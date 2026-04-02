"use client";

import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase/client";
import { employeesApi } from "@/lib/api/employees";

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
  totalWork?: number;
  currentWork?: string;
}

export type Employee = TeamMember;

function mapRowToTeamMember(row: any): TeamMember {
  const roles: string[] = row.roles?.length ? row.roles : (row.role ? [row.role] : []);
  return {
    id: row.id,
    userId: row.auth_uid ?? row.id,
    fullName: row.name ?? "",
    email: row.email ?? "",
    phone: row.phone ?? "",
    area: row.area ?? "",
    roles,
    isOwner: roles.includes("admin") || roles.includes("owner"),
    isActive: row.is_active === true,
    joinedAt: row.joined_at ?? row.created_at ?? "",
    totalWork: row.total_work ?? undefined,
    currentWork: row.current_work ?? undefined,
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
      if (!tenantId) throw new Error("Tenant not loaded. Please refresh and try again.");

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
        throw new Error(result.error ?? "Failed to create employee via API");
      }

      const res = await fetch("/api/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId,
          name: data.fullName,
          email: data.email,
          phone: data.phone || "",
          area: data.area || "",
          role: data.roles?.[0] || "designer",
          roles: data.roles ?? [],
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error ?? "Failed to add employee");
      invalidate();
      return result.id ?? null;
    },
    [tenantId, invalidate]
  );

  const updateMember = useCallback(
    async (id: string, updates: Partial<TeamMember>) => {
      try {
        await employeesApi.update(id, updates);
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
        await employeesApi.deactivate(id);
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

export const useEmployees = useTeam;

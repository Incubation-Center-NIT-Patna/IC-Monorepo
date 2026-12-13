import type { PermissionDefinition } from "../permissions";

export interface RoleDefinition {
  name: string;
  description: string;
  isSystem: boolean;

  permissions: readonly PermissionDefinition[];

  isSuperAdmin?: boolean;
}

export interface Role extends RoleDefinition {
  id: string;
}

export function normalizeRoleName(name: string | null | undefined): string {
  return (name || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "_");
}

export function isReservedSuperAdminName(name: string | null | undefined): boolean {
  return normalizeRoleName(name) === "super_admin";
}

export function isCanonicalSuperAdminRole(role: {
  name?: string | null;
  isSystem?: boolean;
}): boolean {
  return role.isSystem === true && isReservedSuperAdminName(role.name);
}

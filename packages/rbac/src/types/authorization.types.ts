import type { PermissionDefinition } from "../permissions";

export interface PermissionCheckRequest<TResource = unknown> {
  userId: string;

  permission: PermissionDefinition;

  resource?: TResource;
}

export interface PermissionResult {
  allowed: boolean;

  reason?: string;
}

export interface AuthorizationContext {
  userId?: string;

  permissions: PermissionDefinition[];

  isSuperAdmin: boolean;
}

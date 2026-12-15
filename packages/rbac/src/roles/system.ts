import {
  AnalyticsPermissions,
  SettingsPermissions,
} from "../permissions";
import type { RoleDefinition } from "./types";

export const SystemRoles = [
  {
    name: "Super Admin",
    description: "Full access to the entire platform.",
    isSystem: true,
    isSuperAdmin: true,
    permissions: [],
  },
  {
    name: "Developer",
    description: "Read-only technical diagnostics (system settings and analytics).",
    isSystem: true,
    isSuperAdmin: false,
    permissions: [
      SettingsPermissions.READ_ANY,
      AnalyticsPermissions.READ_ANY,
    ],
  },
  {
    name: "Member",
    description:
      "Standard inducted member with access to profile, own activity log, and assigned team resources.",
    isSystem: true,
    isSuperAdmin: false,
    permissions: [],
  },
] as const satisfies readonly RoleDefinition[];

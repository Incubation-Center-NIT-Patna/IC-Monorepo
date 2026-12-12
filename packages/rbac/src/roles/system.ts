import {
  AnalyticsPermissions,
  CmsPermissions,
  InductionPermissions,
  SettingsPermissions,
  TeamPermissions,
  UserPermissions,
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
    description: "Development and technical administration with induction account management.",
    isSystem: true,
    isSuperAdmin: false,
    permissions: [
      UserPermissions.READ_ANY,
      UserPermissions.CREATE_ANY,
      SettingsPermissions.READ_ANY,
      AnalyticsPermissions.READ_ANY,
      CmsPermissions.READ_ANY,
      CmsPermissions.CREATE_ANY,
      CmsPermissions.UPDATE_ANY,
      CmsPermissions.DELETE_ANY,
      InductionPermissions.APPLICATION_READ_ANY,
      InductionPermissions.EVALUATION_READ_ANY,
      InductionPermissions.SETTINGS_READ,
      InductionPermissions.ACCOUNT_READ_ANY,
      InductionPermissions.ACCOUNT_CREATE_ANY,
      InductionPermissions.ACCOUNT_UPDATE_ANY,
    ],
  },
  {
    name: "Member",
    description:
      "Standard inducted member with access to profile, own tasks, own activity log, and assigned team resources.",
    isSystem: true,
    isSuperAdmin: false,
    permissions: [],
  },
] as const satisfies readonly RoleDefinition[];

/**
 * Role-Based Access Control (RBAC) Constants & Configuration
 * 
 * Powered by centralized Fastify API, PostgreSQL Prisma, and BetterAuth.
 */

import { POSITION_PRESETS, getPositionRank } from '@repo/rbac';

export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  MEMBER: 'member',
  DEVELOPER: 'developer',
};

export { POSITION_PRESETS, getPositionRank };

export function sectionBadge(type) {
  if (type === 'GLOBAL') return { label: 'Executive', variant: 'purple' };
  if (type === 'FACULTY') return { label: 'Faculty Team', variant: 'amber' };
  return { label: 'Operational', variant: 'blue' };
}

export const IGNORED_RESOURCE_KEYS = new Set([
  'cms_team',
  'documents',
  'team',
  'teams',
  'user',
  'users',
  'role',
  'roles',
  'settings',
  'activity_log',
  'cms',
]);

export const RESOURCE_LABELS = {
  cms_gallery: 'Gallery',
  cms_notices: 'Notices',
  cms_incubations: 'Incubation',
  cms_events: 'Events',
  cms_talks: 'Entrepreneurship Talks',
  cms_faqs: 'FAQs',
  cms_queries: 'Inquiries',
  induction: 'Induction',
  induction_application: 'Induction',
  induction_evaluation: 'Induction',
  induction_interview: 'Induction',
  induction_settings: 'Induction',
  induction_account: 'Induction',
  analytics: 'Activity Logs',
};

export const ROLE_LABELS = {
  [ROLES.SUPER_ADMIN]: 'Super Admin',
  [ROLES.MEMBER]: 'Member',
  [ROLES.DEVELOPER]: 'Developer',
  'Super Admin': 'Super Admin',
  'Member': 'Member',
  'Developer': 'Developer',
};

export const ROLE_COLORS = {
  [ROLES.SUPER_ADMIN]: {
    bg: 'bg-purple-50',
    text: 'text-purple-700',
    border: 'border-purple-200',
    dot: 'bg-purple-600',
  },
  'Super Admin': {
    bg: 'bg-purple-50',
    text: 'text-purple-700',
    border: 'border-purple-200',
    dot: 'bg-purple-600',
  },
  [ROLES.MEMBER]: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-200',
    dot: 'bg-emerald-600',
  },
  'Member': {
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-200',
    dot: 'bg-emerald-600',
  },
  [ROLES.DEVELOPER]: {
    bg: 'bg-cyan-50',
    text: 'text-cyan-700',
    border: 'border-cyan-200',
    dot: 'bg-cyan-600',
  },
  'Developer': {
    bg: 'bg-cyan-50',
    text: 'text-cyan-700',
    border: 'border-cyan-200',
    dot: 'bg-cyan-600',
  },
};

export const PERMISSIONS = {
  // CMS Permissions
  MANAGE_NOTICES: 'manage:notices',
  MANAGE_INCUBATIONS: 'manage:incubations',
  MANAGE_EVENTS: 'manage:events',
  MANAGE_TALKS: 'manage:talks',
  MANAGE_QUERIES: 'manage:queries',
  MANAGE_TEAM: 'manage:team',
  MANAGE_GALLERY: 'manage:gallery',
  MANAGE_FAQS: 'manage:faqs',

  // Induction Portal Permissions
  INDUCTION_VIEW: 'induction:view',
  INDUCTION_EVALUATE: 'induction:evaluate',
  INDUCTION_SETTINGS: 'induction:settings',

  // Admin & Team Management Permissions
  MANAGE_USERS: 'manage:users',
  MANAGE_TEAMS: 'manage:teams',
  VIEW_AUDIT_LOGS: 'view:audit_logs',
  MANAGE_SETTINGS: 'manage:settings',

  // Member Base
  VIEW_PROFILE: 'view:profile',
  EDIT_PROFILE: 'edit:profile',
};

export const ROLE_PERMISSIONS = {
  [ROLES.SUPER_ADMIN]: Object.values(PERMISSIONS),
  [ROLES.MEMBER]: [
    PERMISSIONS.VIEW_PROFILE,
    PERMISSIONS.EDIT_PROFILE,
  ],
};

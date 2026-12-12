/**
 * Role-Based Access Control (RBAC) Constants & Configuration
 * 
 * Powered by centralized Fastify API, PostgreSQL Prisma, and BetterAuth.
 */

export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  MEMBER: 'member',
  DEVELOPER: 'developer',
};

export const DESIGNATION_PRESETS = {
  OPERATIONAL: ['Lead', 'Co-Lead', 'Member'],
  GLOBAL: [
    'President',
    'Vice President',
    'Secretary',
    'Club Secretary',
    'Joint Secretary',
    'Treasurer',
    'Coordinator',
    'Co-Coordinator',
    'Member',
  ],
  FACULTY: ['Professor-in-Charge', 'Faculty Advisor', 'Member'],
};

const LEAD_DESIGNATIONS = new Set([
  'lead',
  'president',
  'secretary',
  'club secretary',
  'professor-in-charge',
]);

const CO_LEAD_DESIGNATIONS = new Set([
  'co-lead',
  'colead',
  'vice president',
  'joint secretary',
  'treasurer',
  'coordinator',
  'co-coordinator',
  'faculty advisor',
]);

export function getDesignationRank(position) {
  const norm = (position || 'member').trim().toLowerCase();
  if (LEAD_DESIGNATIONS.has(norm)) return 3;
  if (CO_LEAD_DESIGNATIONS.has(norm)) return 2;
  return 1;
}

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
